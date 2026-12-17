"""
NetVision web console - FastAPI backend
========================================
Serves the console (login first, then the dashboard) and a JSON API the
frontend polls. Auth is a signed JWT-style token (HMAC-SHA256) with two
roles: admin (can acknowledge/resolve alerts, add devices) and viewer
(read-only). Default users, overridable by env:

  admin  / netvision   (role: admin)
  viewer / netvision   (role: viewer)

The console prefers live telemetry: a background thread asks Prometheus
for the SNMP demo-switch rates and the ML service gauges. When fresh
samples exist, CORE-SW-01 switches to live data and the banner leaves
demo mode. Otherwise everything is clearly-labelled simulation.
"""

import base64
import hashlib
import hmac
import json
import os
import secrets
import threading
import time
import urllib.parse
import urllib.request

from fastapi import FastAPI, Request
from fastapi.responses import (FileResponse, JSONResponse, RedirectResponse,
                               PlainTextResponse)
from fastapi.staticfiles import StaticFiles

from simulator import (Engine, FLEET, LINKS, RULES, SOURCE, TICK_SECONDS,
                       UNAVAIL)

BASE = os.path.dirname(os.path.abspath(__file__))
SECRET = os.getenv("NV_SECRET", "netvision-console-secret")
USERS = {
    os.getenv("NV_ADMIN_USER", "admin"): dict(
        password=os.getenv("NV_ADMIN_PASSWORD", "netvision"), role="admin"),
    os.getenv("NV_VIEWER_USER", "viewer"): dict(
        password=os.getenv("NV_VIEWER_PASSWORD", "netvision"), role="viewer"),
}
PROMETHEUS_URL = os.getenv("PROMETHEUS_URL", "http://prometheus:9090")
TOKEN_TTL = 12 * 3600
REVOKED = {}            # token signature -> expiry, filled by /api/logout
REVOKED_LOCK = threading.Lock()

engine = Engine()
app = FastAPI(title="NetVision Console", docs_url=None, redoc_url=None,
              openapi_url=None)


# --------------------------------------------------------------------- auth
def _b64(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode()


def make_token(username: str, role: str) -> str:
    header = _b64(json.dumps({"alg": "HS256", "typ": "JWT"}).encode())
    payload = _b64(json.dumps(
        {"sub": username, "role": role,
         "jti": secrets.token_hex(8),
         "exp": int(time.time()) + TOKEN_TTL}).encode())
    sig = _b64(hmac.new(SECRET.encode(),
                        f"{header}.{payload}".encode(),
                        hashlib.sha256).digest())
    return f"{header}.{payload}.{sig}"


def _sig(token: str) -> str:
    parts = token.split(".")
    return parts[2] if len(parts) == 3 else ""


def _revoke(token: str, exp: int) -> None:
    """End a session server-side: the token stops working even if replayed."""
    now = time.time()
    with REVOKED_LOCK:
        for s, e in list(REVOKED.items()):
            if e < now:
                del REVOKED[s]
        REVOKED[_sig(token)] = exp


def _is_revoked(sig: str) -> bool:
    with REVOKED_LOCK:
        return sig in REVOKED


def read_token(token: str):
    try:
        header, payload, sig = token.split(".")
        good = _b64(hmac.new(SECRET.encode(),
                             f"{header}.{payload}".encode(),
                             hashlib.sha256).digest())
        if not hmac.compare_digest(sig, good):
            return None
        if _is_revoked(sig):
            return None
        data = json.loads(base64.urlsafe_b64decode(payload + "=="))
        if data.get("exp", 0) < time.time():
            return None
        return data
    except Exception:
        return None


def current_user(request: Request):
    token = request.cookies.get("nv_token", "")
    return read_token(token)


def require_user(request: Request):
    user = current_user(request)
    if not user:
        return None
    return user


# ------------------------------------------------------- live SNMP bridging
def prometheus_query(q: str):
    """Instant query -> list of (instance, value), or None on failure."""
    url = f"{PROMETHEUS_URL}/api/v1/query?query=" \
          + urllib.parse.quote(q)
    try:
        with urllib.request.urlopen(url, timeout=3) as resp:
            data = json.load(resp)
        result = data.get("data", {}).get("result", [])
        return [(r.get("metric", {}).get("instance", ""),
                 float(r["value"][1])) for r in result]
    except Exception:
        return None


def prometheus_scalar(q: str):
    rows = prometheus_query(q)
    if not rows:
        return None
    return rows[0][1]


def bridge_loop():
    """Poll Prometheus for live SNMP telemetry. Inventory match comes FIRST:
    nothing about the platform state changes unless at least one RX series
    maps to a known FLEET device."""
    while True:
        rx_rows = prometheus_query(
            'sum by (instance) (rate(ifHCInOctets{source!="DEMO"}[2m])) * 8')
        tx_rows = prometheus_query(
            'sum by (instance) (rate(ifHCOutOctets{source!="DEMO"}[2m])) * 8')
        an = prometheus_scalar('netvision_anomaly_detected')
        fc = prometheus_scalar('netvision_forecast_bps')
        # demo-switch is a smoke-test target, not lab telemetry: the source
        # label filters it at query level; the name filter is a second line.
        rx_rows = [r for r in (rx_rows or []) if r[0] != "demo-switch"]
        tx_rows = [r for r in (tx_rows or []) if r[0] != "demo-switch"]
        with engine.lock:
            tx_map = {inst: v for inst, v in tx_rows}
            # inventory match first: only FLEET devices that have samples
            matched = []
            for inst, bps in rx_rows:
                ip = inst.split(":")[0]
                dev = next((d for d in engine.devices.values()
                            if d.meta["ip"] == ip), None)
                if dev is None or not dev.samples:
                    continue
                matched.append((inst, bps, dev))
            if matched:
                # no mode/last_sample/totals change before a match exists
                engine.live.update(mode="live", last_sample=time.time(),
                                   anomaly=int(an or 0),
                                   forecast_bps=fc or 0.0)
                engine.live["rx_bps"] = sum(bps for _, bps, _ in matched)
                matched_tx = [tx_map[inst] for inst, _, _ in matched
                              if inst in tx_map]
                engine.live["tx_bps"] = (sum(matched_tx)
                                         if matched_tx else None)
                for inst, bps, dev in matched:
                    s = dev.samples[-1]
                    s["rx"] = round(bps / 1e6, 1)
                    s["ts"] = time.time()
                    if inst in tx_map:
                        s["tx"] = round(tx_map[inst] / 1e6, 1)
                        s["live_fields"] = ["rx", "tx"]
                    else:
                        s["tx"] = None
                        s["live_fields"] = ["rx"]
                    s["source_type"] = "LIVE"
            else:
                # no matching row at all: state untouched, only timeout check
                stale = (engine.live["last_sample"] is None
                         or time.time() - engine.live["last_sample"] > 300)
                if stale:
                    engine.live["mode"] = SOURCE
        time.sleep(15)


def _series_avg(d, field, samples, ndigits=1):
    vals = [s[field] for s in d.samples[-samples:]
            if s[field] is not None]
    return round(sum(vals) / len(vals), ndigits) if vals else None


def _series_peak(d, field, samples, ndigits=1):
    vals = [s[field] for s in d.samples[-samples:] if s[field] is not None]
    return round(max(vals), ndigits) if vals else None


# --------------------------------------------------------------- API routes
@app.post("/api/login")
async def login(request: Request):
    body = await request.json()
    username = str(body.get("username", "")).strip()
    password = str(body.get("password", ""))
    record = USERS.get(username)
    if not record or not hmac.compare_digest(record["password"], password):
        return JSONResponse({"error": "Invalid username or password"},
                            status_code=401)
    token = make_token(username, record["role"])
    resp = JSONResponse({"ok": True, "username": username,
                         "role": record["role"]})
    resp.set_cookie("nv_token", token, httponly=True, samesite="lax",
                    max_age=TOKEN_TTL)
    return resp


@app.get("/dev-login")
async def dev_login(u: str = "", p: str = ""):
    """Headless-testing shortcut; only exists when NV_DEV_LOGIN=1."""
    if os.getenv("NV_DEV_LOGIN") != "1":
        return JSONResponse({"error": "disabled"}, status_code=404)
    record = USERS.get(u)
    if not record or record["password"] != p:
        return JSONResponse({"error": "bad credentials"}, status_code=401)
    resp = RedirectResponse("/")
    resp.set_cookie("nv_token", make_token(u, record["role"]),
                    httponly=True, samesite="lax", max_age=TOKEN_TTL)
    return resp


@app.post("/api/logout")
async def logout(request: Request):
    """Clear the cookie and revoke the token it carried."""
    token = request.cookies.get("nv_token", "")
    data = read_token(token) if token else None
    if data:
        _revoke(token, int(data.get("exp", 0)))
    resp = JSONResponse({"ok": True})
    resp.delete_cookie("nv_token")
    return resp


@app.get("/api/me")
async def me(request: Request):
    user = require_user(request)
    if not user:
        return JSONResponse({"error": "auth"}, status_code=401)
    return {"username": user["sub"], "role": user["role"]}


@app.get("/api/overview")
async def api_overview(request: Request):
    if not require_user(request):
        return JSONResponse({"error": "auth"}, status_code=401)
    with engine.lock:
        return engine.overview()


@app.get("/api/monitoring")
async def api_monitoring(request: Request, points: int = 60):
    if not require_user(request):
        return JSONResponse({"error": "auth"}, status_code=401)
    points = max(10, min(points, 120))
    with engine.lock:
        online = [d for d in engine.devices.values() if d.cur and d.cur["up"]]
        rx = engine.agg_series("rx", points)
        tx = engine.agg_series("tx", points)
        utils = []
        m = min(len(d.samples) for d in online) if online else 0
        m = min(m, points)
        for k in range(-m, 0):
            vals = [d.samples[k]["util"] for d in online
                    if d.samples[k]["util"] is not None]
            utils.append(round(sum(vals) / len(vals), 1) if vals else None)
        rows = []
        for d in online:
            s = d.cur
            rows.append(dict(device=d.meta["name"], iface="Gi0/1"
                             if d.meta["type"] in ("Router", "Switch")
                             else "eth0",
                             speed="1G" if d.meta["cap"] <= 1000 else "10G",
                             state="Congested" if (s["util"] is not None
                                                   and s["util"] >= 85)
                             else "Up",
                             util=s["util"],
                             rate=(round(s["rx"], 1)
                                   if s["rx"] is not None else None),
                             errors=0))
        rows.sort(key=lambda r: (r["util"] is None, -(r["util"] or 0)))
        fc = engine.forecast(30)
        strip = [dict(name=d.meta["name"], util=d.cur["util"],
                      rx=(round(d.cur["rx"])
                          if d.cur["rx"] is not None else None))
                 for d in sorted(
                     online,
                     key=lambda x: (x.cur["util"] is None,
                                    -(x.cur["util"] or 0)))[:4]]
        return dict(mode=engine.live["mode"], strip=strip,
                    rx=rx, tx=tx, util=utils,
                    rx_now=(round(rx[-1] / 1000, 2)
                            if rx and rx[-1] is not None else None),
                    tx_now=(round(tx[-1] / 1000, 2)
                            if tx and tx[-1] is not None else None),
                    util_now=utils[-1] if utils else None,
                    interfaces=rows[:8], forecast=fc,
                    live=engine.live)


@app.get("/api/topology")
async def api_topology(request: Request):
    if not require_user(request):
        return JSONResponse({"error": "auth"}, status_code=401)
    with engine.lock:
        nodes = []
        for d in engine.devices.values():
            s = d.cur or {}
            nodes.append(dict(id=d.id, name=d.meta["name"], ip=d.meta["ip"],
                              type=d.meta["type"],
                              location=d.meta["location"],
                              state=engine.device_state(d),
                              util=s.get("util"),
                              cpu=s.get("cpu"), mem=s.get("mem"),
                              lat=s.get("lat"), loss=s.get("loss"),
                              rx=s.get("rx"), tx=s.get("tx"),
                              protocols=d.meta["protocols"],
                              uplink=d.meta.get("uplink")))
        links = []
        for a, b in LINKS:
            u = ((engine.devices[a].cur or {}).get("util")
                 if a in engine.devices else None)
            links.append(dict(a=a, b=b,
                              util=round(u, 1) if u is not None else None))
        return dict(nodes=nodes, links=links)


@app.get("/api/devices")
async def api_devices(request: Request):
    if not require_user(request):
        return JSONResponse({"error": "auth"}, status_code=401)
    with engine.lock:
        out = []
        for d in engine.devices.values():
            s = d.cur or {}
            out.append(dict(
                id=d.id, name=d.meta["name"], ip=d.meta["ip"],
                type=d.meta["type"], location=d.meta["location"],
                protocols=d.meta["protocols"], uplink=d.meta.get("uplink"),
                state=engine.device_state(d),
                cpu=s.get("cpu"), mem=s.get("mem"),
                lat=s.get("lat"), rx=s.get("rx"),
                ts=s.get("ts"), source_type=s.get("source_type"),
                live_fields=s.get("live_fields"),
                live=bool(d.meta.get("live"))
                and engine.live["mode"] == "live"))
        return dict(mode=engine.live["mode"], devices=out)


@app.get("/api/predictive")
async def api_predictive(request: Request, horizon: int = 30):
    if not require_user(request):
        return JSONResponse({"error": "auth"}, status_code=401)
    horizon = 30 if horizon not in (10, 20, 30) else horizon
    with engine.lock:
        fc = engine.forecast(horizon)
        fc["mode"] = engine.live["mode"]
        fc["live_forecast_bps"] = engine.live["forecast_bps"]
        return fc


@app.get("/api/anomalies")
async def api_anomalies(request: Request):
    if not require_user(request):
        return JSONResponse({"error": "auth"}, status_code=401)
    with engine.lock:
        signals = engine.anomalies()
        devs = len({s["device"] for s in signals})
        return dict(mode=engine.live["mode"], signals=signals,
                    devices_affected=devs, baseline_window=60,
                    counts=dict(
                        critical=len([s for s in signals
                                      if s["severity"] == "critical"]),
                        warning=len([s for s in signals
                                     if s["severity"] == "warning"]),
                        info=len([s for s in signals
                                  if s["severity"] == "info"])),
                    live_anomaly=engine.live["anomaly"])


@app.get("/api/rca")
async def api_rca(request: Request):
    if not require_user(request):
        return JSONResponse({"error": "auth"}, status_code=401)
    with engine.lock:
        return dict(mode=engine.live["mode"], incidents=engine.incidents())


@app.get("/api/alerts")
async def api_alerts(request: Request):
    if not require_user(request):
        return JSONResponse({"error": "auth"}, status_code=401)
    with engine.lock:
        alerts = list(reversed(engine.alerts[-120:]))
        return dict(mode=engine.live["mode"], alerts=alerts,
                    unresolved=len([a for a in engine.alerts
                                    if a["state"] == "open"]),
                    critical=len([a for a in engine.alerts
                                  if a["state"] == "open"
                                  and a["severity"] == "critical"]),
                    resolved=len([a for a in engine.alerts
                                  if a["state"] == "resolved"]))


@app.post("/api/alerts/{alert_id}/ack")
async def api_ack(alert_id: int, request: Request):
    user = require_user(request)
    if not user:
        return JSONResponse({"error": "auth"}, status_code=401)
    if user["role"] != "admin":
        return JSONResponse({"error": "viewer role is read-only"},
                            status_code=403)
    with engine.lock:
        for a in engine.alerts:
            if a["id"] == alert_id and a["state"] == "open":
                a["state"] = "acknowledged"
                a["ack_by"] = user["sub"]
                return {"ok": True}
    return JSONResponse({"error": "not found"}, status_code=404)


@app.post("/api/alerts/{alert_id}/resolve")
async def api_resolve(alert_id: int, request: Request):
    user = require_user(request)
    if not user:
        return JSONResponse({"error": "auth"}, status_code=401)
    if user["role"] != "admin":
        return JSONResponse({"error": "viewer role is read-only"},
                            status_code=403)
    with engine.lock:
        for a in engine.alerts:
            if a["id"] == alert_id:
                a["state"] = "resolved"
                a["resolved_at"] = time.time()
                engine._open_by_key.pop((a["device"], a["rule"]), None)
                return {"ok": True}
    return JSONResponse({"error": "not found"}, status_code=404)


@app.get("/api/reports")
async def api_reports(request: Request, tab: str = "availability",
                      samples: int = 60):
    if not require_user(request):
        return JSONResponse({"error": "auth"}, status_code=401)
    samples = 60 if samples not in (20, 40, 60) else samples
    with engine.lock:
        devs = list(engine.devices.values())
        online = [d for d in devs if d.cur and d.cur["up"]]
        window_up = sum(1 for d in devs for s in d.samples[-samples:]
                        if s["up"])
        window_total = sum(len(d.samples[-samples:]) for d in devs) or 1
        data = dict(
            mode=engine.live["mode"], tab=tab, samples=samples,
            generated=time.strftime("%-I:%M:%S %p"),
            window=f"{samples} x 1 min",
            devices=len(devs), online=len(online),
            availability=round(window_up / window_total * 100, 2),
            health=engine.health(),
            open_alerts=len([a for a in engine.alerts
                             if a["state"] == "open"]),
            anomalies=len(engine.anomalies()),
        )
        data["status_dist"] = dict(
            healthy=len([d for d in online
                         if engine.device_state(d) == "healthy"]),
            warning=len([d for d in online
                         if engine.device_state(d) == "warning"]),
            critical=len([d for d in online
                          if engine.device_state(d) == "critical"]),
            offline=len(devs) - len(online))
        if tab == "performance":
            data["rows"] = [dict(
                name=d.meta["name"],
                cpu=_series_avg(d, "cpu", samples),
                mem=_series_avg(d, "mem", samples),
                lat=_series_avg(d, "lat", samples),
                loss=_series_avg(d, "loss", samples, 2))
                for d in online]
        elif tab == "traffic":
            data["rows"] = [dict(
                name=d.meta["name"],
                rx=_series_avg(d, "rx", samples),
                tx=_series_avg(d, "tx", samples),
                peak=_series_peak(d, "rx", samples),
                util=_series_avg(d, "util", samples))
                for d in online]
        elif tab == "anomalies":
            data["signals"] = engine.anomalies()
        elif tab == "incidents":
            data["incidents"] = engine.incidents()
            data["alerts"] = [a for a in engine.alerts[-samples:]]
        elif tab == "predictive":
            data["forecast"] = engine.forecast(30)
        return data


@app.get("/api/reports.csv")
async def api_reports_csv(request: Request, tab: str = "performance",
                          samples: int = 60):
    if not require_user(request):
        return JSONResponse({"error": "auth"}, status_code=401)
    samples = 60 if samples not in (20, 40, 60) else samples
    with engine.lock:
        online = [d for d in engine.devices.values() if d.cur and d.cur["up"]]
        lines = ["device,cpu_avg,mem_avg,latency_avg_ms,loss_avg_pct,"
                 "rx_avg_mbps,tx_avg_mbps,util_avg_pct"]
        for d in online:
            w = d.samples[-samples:]
            n = max(len(w), 1)
            lines.append(",".join([
                d.meta["name"],
                f"{sum(s['cpu'] for s in w) / n:.1f}",
                f"{sum(s['mem'] for s in w) / n:.1f}",
                f"{sum(s['lat'] for s in w) / n:.1f}",
                f"{sum(s['loss'] for s in w) / n:.2f}",
                f"{sum(s['rx'] for s in w) / n:.1f}",
                f"{sum(s['tx'] for s in w) / n:.1f}",
                f"{sum(s['util'] for s in w) / n:.1f}"]))
        return PlainTextResponse("\n".join(lines),
                                 media_type="text/csv",
                                 headers={"Content-Disposition":
                                          "attachment; filename="
                                          "netvision-report.csv"})


@app.get("/api/settings")
async def api_settings(request: Request):
    if not require_user(request):
        return JSONResponse({"error": "auth"}, status_code=401)
    with engine.lock:
        last = engine.live["last_sample"]
        return dict(
            mode=engine.live["mode"],
            unavailable=sorted(UNAVAIL),
            last_sample=(time.strftime("%-I:%M:%S %p", time.localtime(last))
                         if last else "none received"),
            sample_interval="1 minute per stored sample",
            devices_monitored=len(engine.devices),
            tick_seconds=TICK_SECONDS,
            rules=RULES,
            users=[{"username": u, "role": r["role"]}
                   for u, r in USERS.items()])


# --------------------------------------------------------------- static app
@app.get("/login")
async def login_page():
    return FileResponse(os.path.join(BASE, "static", "login.html"))


@app.get("/")
async def index(request: Request):
    if not current_user(request):
        return RedirectResponse("/login")
    return FileResponse(os.path.join(BASE, "static", "console", "index.html"))


app.mount("/static", StaticFiles(directory=os.path.join(BASE, "static")),
          name="static")


@app.on_event("startup")
def start_background():
    threading.Thread(target=engine.run_forever, daemon=True).start()
    threading.Thread(target=bridge_loop, daemon=True).start()
