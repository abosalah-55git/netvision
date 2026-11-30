import React, { useEffect, useRef } from "react";
import { donut, donutLight } from "../charts";

export function Donut({ pct, color, label, sub }) {
  const ref = useRef(null);
  useEffect(() => {
    if (ref.current && pct != null) donut(ref.current, pct, color, label, sub);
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
