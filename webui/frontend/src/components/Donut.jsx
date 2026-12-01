import React, { useEffect, useRef } from "react";
import { donut, donutLight } from "../charts";

export function Donut({ pct, color, label, sub }) {
  const ref = useRef(null);
  useEffect(() => {
    if (!ref.current) return;
    if (pct != null) donut(ref.current, pct, color, label, sub);
    else donut(ref.current, 0, "rgba(120,140,180,.25)", "N/A", "NO DATA");
  });
  return <canvas className="chart mt" ref={ref} />;
}

export function DonutLight({ parts, style }) {
  const ref = useRef(null);
  useEffect(() => {
    if (ref.current && parts) donutLight(ref.current, parts);
  });
  return <canvas style={style} ref={ref} />;
}
