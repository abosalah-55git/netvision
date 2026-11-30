"""Integration test: mock Prometheus HTTP API -> fetch -> train -> judge -> forecast -> alert."""
import json, sys, threading, os
from http.server import BaseHTTPRequestHandler, HTTPServer
from urllib.parse import urlparse
import numpy as np, pandas as pd
sys.path.insert(0, "ml"); sys.path.insert(0, "collector")
import anomaly, forecast, alerting

rng = np.random.default_rng(11)
STEP = 60
now = pd.Timestamp.now(tz="UTC").floor("min")
idx = pd.date_range(end=now, periods=24 * 60, freq="1min")
hour = idx.hour + idx.minute / 60
base = 30e6 + 25e6 * (np.sin((hour - 6) / 24 * 2 * np.pi) + 1) / 2
vals = np.asarray(base * rng.uniform(0.9, 1.1, len(idx)))
SPIKE = os.environ.get("SPIKE", "0") == "1"
if SPIKE:
    vals[-1] *= 6

class H(BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def do_GET(self):
        assert urlparse(self.path).path == "/api/v1/query_range"
        body = {"status": "success", "data": {"resultType": "matrix", "result": [
            {"metric": {"instance": "demo-switch"}, "values": [[int(t.timestamp()), str(v)] for t, v in zip(idx, vals)]}]}}
        b = json.dumps(body).encode()
        self.send_response(200); self.send_header("Content-Type", "application/json"); self.end_headers(); self.wfile.write(b)

srv = HTTPServer(("127.0.0.1", 9099), H)
threading.Thread(target=srv.serve_forever, daemon=True).start()

print("INPUT  : query = rate(ifHCInOctets{instance=\"demo-switch\"}[5m]) * 8")
print(f"INPUT  : {len(idx)} points (24 h, 1-min step), spike injected in last point = {SPIKE}")
hist = anomaly.fetch_history("http://127.0.0.1:9099", 'rate(ifHCInOctets{instance="demo-switch"}[5m]) * 8', hours=24)
print(f"STEP 1 : fetched {len(hist)} points from the Prometheus API")
det = anomaly.AnomalyDetector(); det.train(hist.iloc[:-1])
print("STEP 2 : Isolation Forest trained")
r = det.judge(hist)
print(f"STEP 3 : latest value = {r.value/1e6:.1f} Mbps | score = {r.score:.3f} | anomaly = {r.is_anomaly}")
fc = forecast.forecast(hist, 30, 80e6)
print(f"STEP 4 : forecast ({fc.engine}) in 30 min = {fc.predicted_bps/1e6:.1f} Mbps | crosses 80 Mbps = {fc.crosses_threshold}")
if r.is_anomaly:
    alerting.notify(f"NetVision anomaly: traffic is {r.value/1e6:.1f} Mbps")
    print("STEP 5 : alert dispatched (channels without credentials are skipped)")
else:
    print("STEP 5 : no alert (traffic normal)")
