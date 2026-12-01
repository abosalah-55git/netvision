/* NetVision Console — tiny canvas chart helpers (no dependencies), React port */
const dpr = () => window.devicePixelRatio || 1;

function ctx2d(canvas, cssH) {
  const w = canvas.clientWidth || canvas.parentElement.clientWidth || 600;
  const d = dpr();
  canvas.width = w * d;
  canvas.height = cssH * d;
  canvas.style.height = cssH + "px";
  const c = canvas.getContext("2d");
  c.scale(d, d);
  return { c, w, h: cssH };
}

function scaleVals(series) {
  let max = 0;
  series.forEach(s => s.values.forEach(v => {
    if (typeof v === "number" && v > max) max = v;
  }));
  if (max <= 0) max = 1;
  const mag = Math.pow(10, Math.floor(Math.log10(max)));
  const n = max / mag;
  const nice = (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * mag;
  return nice;
}

/* Multi-series line/area chart.
   series: [{values:[], color:"#..", fill:true, dashed:false, projFrom:index|null}]
   opts: {height, yFmt(v), band:{upper:[],lower:[],color}, xLabels} */
export function line(canvas, series, opts) {
  opts = opts || {};
  const H = opts.height || 220;
  const { c, w, h } = ctx2d(canvas, H);
  const padL = 44, padR = 10, padT = 14, padB = 24;
  const iw = w - padL - padR, ih = h - padT - padB;
  const all = series.concat(opts.band ? [{ values: opts.band.upper }, { values: opts.band.lower }] : []);
  const maxV = scaleVals(all.filter(s => s.values.length));
  const n = Math.max(...series.map(s => s.values.length), 2);
  const X = i => padL + (i / (n - 1)) * iw;
  const Y = v => padT + ih - (v / maxV) * ih;

  c.strokeStyle = "rgba(120,140,180,.12)";
  c.fillStyle = "rgba(120,140,180,.65)";
  c.font = "10px Inter, system-ui";
  c.textAlign = "right";
  const ticks = 4;
  for (let t = 0; t <= ticks; t++) {
    const v = (maxV / ticks) * t;
    const y = Y(v);
    c.beginPath(); c.moveTo(padL, y); c.lineTo(w - padR, y); c.stroke();
    c.fillText(opts.yFmt ? opts.yFmt(v) : String(Math.round(v)), padL - 8, y + 3);
  }
  c.textAlign = "center";
  const xl = opts.xLabels || ["-" + (n - 1) + "m", "-" + Math.round((n - 1) / 2) + "m", "now"];
  [0, Math.floor((n - 1) / 2), n - 1].forEach((i, k) => {
    c.fillText(xl[k] || "", X(i), h - 8);
  });

  if (opts.band && opts.band.upper.length) {
    const b = opts.band;
    c.beginPath();
    b.upper.forEach((v, i) => { const x = X(n - b.upper.length + i); i ? c.lineTo(x, Y(v)) : c.moveTo(x, Y(v)); });
    for (let i = b.lower.length - 1; i >= 0; i--) c.lineTo(X(n - b.lower.length + i), Y(b.lower[i]));
    c.closePath();
    c.fillStyle = b.color || "rgba(139,140,248,.13)";
    c.fill();
  }

  series.forEach(s => {
    if (!s.values.length) return;
    const solidEnd = s.projFrom != null ? s.projFrom : s.values.length - 1;
    if (s.fill) {
      /* fill each measured run separately; a null ends the run (gap) */
      const grad = c.createLinearGradient(0, padT, 0, h - padB);
      grad.addColorStop(0, s.color + "55");
      grad.addColorStop(1, s.color + "05");
      c.fillStyle = grad;
      let run = [];
      const flush = () => {
        if (run.length < 2) { run = []; return; }
        c.beginPath();
        c.moveTo(X(run[0][0]), Y(0));
        run.forEach(([i, v]) => c.lineTo(X(i), Y(v)));
        c.lineTo(X(run[run.length - 1][0]), Y(0));
        c.closePath();
        c.fill();
        run = [];
      };
      s.values.slice(0, solidEnd + 1).forEach((v, i) => {
        if (v == null) flush(); else run.push([i, v]);
      });
      flush();
    }
    c.beginPath();
    c.setLineDash([]);
    let pen = false;
    s.values.slice(0, solidEnd + 1).forEach((v, i) => {
      if (v == null) { pen = false; return; }
      pen ? c.lineTo(X(i), Y(v)) : c.moveTo(X(i), Y(v));
      pen = true;
    });
    c.strokeStyle = s.color; c.lineWidth = 1.8; c.stroke();
    if (s.projFrom != null && s.projFrom < s.values.length - 1) {
      c.beginPath();
      c.setLineDash([5, 4]);
      s.values.slice(s.projFrom).forEach((v, i) => { i ? c.lineTo(X(s.projFrom + i), Y(v)) : c.moveTo(X(s.projFrom), Y(v)); });
      c.stroke();
      c.setLineDash([]);
    }
    c.lineWidth = 1;
  });
}

/* Donut gauge (dark card) */
export function donut(canvas, pct, color, label, sub) {
  const { c, w, h } = ctx2d(canvas, 150);
  const cx = w / 2, cy = h / 2 - 6, r = Math.min(w, h) / 2 - 18;
  c.lineWidth = 11;
  c.lineCap = "round";
  c.strokeStyle = "rgba(120,140,180,.15)";
  c.beginPath(); c.arc(cx, cy, r, 0, Math.PI * 2); c.stroke();
  c.strokeStyle = color;
  c.beginPath();
  c.arc(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + (Math.PI * 2) * Math.min(pct, 100) / 100);
  c.stroke();
  c.fillStyle = "#dce5f4";
  c.font = "700 26px Inter, system-ui";
  c.textAlign = "center";
  c.fillText(label, cx, cy + 2);
  c.fillStyle = "rgba(120,140,180,.8)";
  c.font = "9px Inter, system-ui";
  c.fillText(sub || "", cx, cy + 17);
}

/* Report-page donut (light background) */
export function donutLight(canvas, parts) {
  const { c, w, h } = ctx2d(canvas, 230);
  const cx = w / 2, cy = h / 2, r = Math.min(w, h) / 2 - 10;
  const total = parts.reduce((a, p) => a + p.value, 0) || 1;
  let a0 = -Math.PI / 2;
  parts.forEach(p => {
    const a1 = a0 + (p.value / total) * Math.PI * 2;
    c.beginPath();
    c.moveTo(cx, cy);
    c.arc(cx, cy, r, a0, a1);
    c.closePath();
    c.fillStyle = p.color;
    c.fill();
    a0 = a1;
  });
  c.beginPath();
  c.arc(cx, cy, r * 0.58, 0, Math.PI * 2);
  c.fillStyle = "#f2f5fa";
  c.fill();
}
