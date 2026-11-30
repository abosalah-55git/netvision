"""
NetVision - ML service (Levels 2 + 3)
======================================
Runs in a loop:
  every INTERVAL_SECONDS : judge the latest traffic point (Isolation Forest)
  every 10 minutes       : forecast 30 minutes ahead (Prophet / seasonal-naive)

Exposes its own Prometheus metrics on :8000 so Grafana can draw
anomalies and forecasts next to the raw traffic:
  netvision_anomaly_detected   0/1 for the latest point
  netvision_anomaly_score      Isolation Forest score (lower = stranger)
  netvision_forecast_bps       predicted traffic 30 minutes ahead
"""

import os
import time

from prometheus_client import Gauge, start_http_server

import alerting
import anomaly
import forecast

PROMETHEUS_URL = os.getenv("PROMETHEUS_URL", "http://localhost:9090")
QUERY = os.getenv(
    "QUERY", 'rate(ifHCInOctets{instance="demo-switch"}[5m]) * 8')
INTERVAL = int(os.getenv("INTERVAL_SECONDS", "30"))
THRESHOLD_BPS = float(os.getenv("THRESHOLD_BPS", "8e7"))   # 80 Mbps

anomaly_detected = Gauge("netvision_anomaly_detected",
                         "1 if the latest traffic point is an anomaly")
anomaly_score = Gauge("netvision_anomaly_score",
                      "Isolation Forest score of the latest point")
forecast_bps = Gauge("netvision_forecast_bps",
                     "Forecasted traffic (bits/sec) 30 minutes ahead")


def main() -> None:
    start_http_server(8000)
    print(f"[ml] metrics on :8000, prometheus at {PROMETHEUS_URL}")

    detector = anomaly.AnomalyDetector()
    trained = False
    last_forecast = 0.0

    while True:
        try:
            history = anomaly.fetch_history(PROMETHEUS_URL, QUERY, hours=24)
            if not trained and len(history) > 60:
                detector.train(history)
                trained = True
                print(f"[ml] Isolation Forest trained on {len(history)} points")

            if trained:
                result = detector.judge(history)
                anomaly_detected.set(int(result.is_anomaly))
                anomaly_score.set(result.score)
                if result.is_anomaly:
                    text = (f"NetVision anomaly: traffic is "
                            f"{result.value / 1e6:.1f} Mbps "
                            f"(score {result.score:.3f}) at "
                            f"{result.timestamp:%H:%M}")
                    print(f"[ml] {text}")
                    alerting.notify(text)

            if time.time() - last_forecast > 600 and len(history) > 288:
                fc = forecast.forecast(history, horizon_minutes=30,
                                       threshold_bps=THRESHOLD_BPS)
                forecast_bps.set(fc.predicted_bps)
                last_forecast = time.time()
                print(f"[ml] forecast ({fc.engine}): "
                      f"{fc.predicted_bps / 1e6:.1f} Mbps in 30 min")
                if fc.crosses_threshold:
                    text = ("NetVision forecast: link will cross "
                            f"{THRESHOLD_BPS / 1e6:.0f} Mbps within 30 min "
                            f"(predicted {fc.predicted_bps / 1e6:.1f} Mbps).\n"
                            + "\n".join(f"- {s}" for s in fc.suggestions))
                    alerting.notify(text)

        except Exception as exc:                      # noqa: BLE001
            print(f"[ml] loop error (will retry): {exc}")

        time.sleep(INTERVAL)


if __name__ == "__main__":
    main()
