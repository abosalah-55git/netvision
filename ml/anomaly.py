"""
NetVision Level 2 - Anomaly Detection
======================================
Learns what "normal" network traffic looks like with an Isolation Forest
(scikit-learn) and flags anything unusual: sudden spikes, drops, attacks,
a misbehaving host, etc.

Isolation Forest in one sentence: it randomly isolates points; weird points
are easier to isolate, so they get a low score. No labelled data needed -
perfect for networks, where you never have a list of "all possible problems".
"""

from dataclasses import dataclass

import numpy as np
import pandas as pd
import requests
from sklearn.ensemble import IsolationForest


@dataclass
class AnomalyResult:
    is_anomaly: bool
    score: float          # Isolation Forest score: lower = stranger
    value: float          # the traffic value that was judged (bits/sec)
    timestamp: pd.Timestamp


def fetch_history(prometheus_url: str, query: str, hours: int = 24,
                  step: str = "60s") -> pd.Series:
    """Pull a metric's history from the Prometheus HTTP API into a Series."""
    end = pd.Timestamp.now(tz="UTC")
    start = end - pd.Timedelta(hours=hours)
    resp = requests.get(
        f"{prometheus_url}/api/v1/query_range",
        params={"query": query, "start": start.isoformat(),
                "end": end.isoformat(), "step": step},
        timeout=30,
    )
    resp.raise_for_status()
    result = resp.json()["data"]["result"]
    if not result:
        raise ValueError(f"Prometheus returned no data for query: {query}")
    values = result[0]["values"]          # [[unix_ts, "value"], ...]
    series = pd.Series(
        [float(v) for _, v in values],
        index=pd.to_datetime([t for t, _ in values], unit="s", utc=True),
        name="traffic_bps",
    )
    return series


def build_features(series: pd.Series) -> pd.DataFrame:
    """
    Turn the raw traffic series into features the model can judge:
      - value      : current traffic level
      - diff       : how fast it is changing (spikes stand out here)
      - hour_sin/cos: time of day (11pm traffic differs from 11am)
    """
    df = pd.DataFrame({"value": series})
    df["diff"] = df["value"].diff().fillna(0)
    hour = df.index.hour + df.index.minute / 60
    df["hour_sin"] = np.sin(2 * np.pi * hour / 24)
    df["hour_cos"] = np.cos(2 * np.pi * hour / 24)
    return df


class AnomalyDetector:
    """Train once on history, then judge each new point."""

    def __init__(self, contamination: float = 0.02):
        # contamination = expected share of anomalies in the data (2%)
        self.model = IsolationForest(contamination=contamination,
                                     random_state=42)
        self.trained = False

    def train(self, series: pd.Series) -> None:
        features = build_features(series)
        self.model.fit(features)
        self.trained = True

    def judge(self, series: pd.Series) -> AnomalyResult:
        """Judge the LATEST point of the series."""
        if not self.trained:
            raise RuntimeError("train() first")
        features = build_features(series)
        latest = features.iloc[[-1]]
        prediction = self.model.predict(latest)[0]        # -1 anomaly, 1 normal
        score = float(self.model.score_samples(latest)[0])
        return AnomalyResult(
            is_anomaly=(prediction == -1),
            score=score,
            value=float(latest["value"].iloc[0]),
            timestamp=series.index[-1],
        )


def demo() -> None:
    """Offline test: synthetic traffic with one injected spike."""
    rng = np.random.default_rng(7)
    hours = pd.date_range("2026-11-25", periods=48, freq="h", tz="UTC")
    traffic = 30e6 + 20e6 * np.sin(np.arange(48) / 24 * 2 * np.pi) \
        + rng.normal(0, 2e6, 48)
    traffic[-1] *= 6                                    # injected anomaly (latest point)
    series = pd.Series(traffic, index=hours, name="traffic_bps")

    detector = AnomalyDetector()
    detector.train(series.iloc[:-1])                    # train on history
    result = detector.judge(series)                     # judge the spike point
    print(f"value      : {result.value:,.0f} bps")
    print(f"score      : {result.score:.3f}")
    print(f"is_anomaly : {result.is_anomaly}")
    assert result.is_anomaly, "demo failed: the injected spike was not caught"
    print("demo OK: the injected anomaly was caught")


if __name__ == "__main__":
    demo()
