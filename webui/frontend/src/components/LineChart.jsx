import React, { useEffect, useRef } from "react";
import { line } from "../charts";

export default function LineChart({ series, opts, className = "chart mt", style }) {
  const ref = useRef(null);
  useEffect(() => {
    if (ref.current && series) line(ref.current, series, opts || {});
  });
  return <canvas className={className} style={style} ref={ref} />;
}
