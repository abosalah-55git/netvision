"""
NetVision Level 3 - Traffic Forecasting + Remediation
======================================================
Forecasts interface traffic ~30-60 minutes ahead so the admin can act
BEFORE the link congests. This is what makes NetVision "predictive"
instead of just reactive monitoring.

Two engines:
  1. Prophet (default, if installed): made for series with daily/weekly
     seasonality - exactly how network traffic behaves.
  2. Seasonal-naive fallback (pure numpy): "tomorrow looks like today"
     + a short trend. Zero dependencies, always works, easy to explain.

If the forecast crosses the link capacity threshold, NetVision prints a
remediation suggestion (what to check or do), which is Level 3's second job.
"""

from dataclasses import dataclass, field

import numpy as np
import pandas as pd

try:
    from prophet import Prophet
    HAS_PROPHET = True
except ImportError:
    HAS_PROPHET = False


@dataclass
class ForecastResult:
    horizon_minutes: int
    predicted_bps: float
    threshold_bps: float
    crosses_threshold: bool
    engine: str
    suggestions: list = field(default_factory=list)


REMEDIATION_PLAYBOOK = [
    "Check top talkers: which host/port is generating the extra traffic "
    "(NetFlow or the switch's 'show interface' counters).",
    "Apply QoS / rate-limit on non-critical traffic (backups, updates) "
    "until the peak passes.",
    "Check for a loop or broadcast storm if the growth is sudden and steep.",
    "If the peak repeats daily at the same hour, plan a link upgrade or "
    "reschedule heavy jobs (backups/replication) to off-peak hours.",
]


def forecast(series: pd.Series, horizon_minutes: int = 30,
             threshold_bps: float = 80e6) -> ForecastResult:
    """Forecast traffic `horizon_minutes` ahead from a 5-min-step series."""
    series = series.resample("5min").mean().dropna()

    predicted, engine = None, "seasonal-naive"
    if HAS_PROPHET:
        try:
            df = series.reset_index()
            df.columns = ["ds", "y"]
            df["ds"] = df["ds"].dt.tz_localize(None)
            model = Prophet(daily_seasonality=True, weekly_seasonality=True)
            model.fit(df)
            future = model.make_future_dataframe(
                periods=horizon_minutes // 5, freq="5min")
            prediction = model.predict(future)
            predicted = float(prediction["yhat"].iloc[-1])
            engine = "prophet"
        except Exception as exc:                      # noqa: BLE001
            print(f"[forecast] Prophet failed ({exc}); using fallback")
    if predicted is None:
        predicted = _seasonal_naive(series, horizon_minutes)

    crosses = predicted >= threshold_bps
    suggestions = REMEDIATION_PLAYBOOK if crosses else []
    return ForecastResult(
        horizon_minutes=horizon_minutes,
        predicted_bps=predicted,
        threshold_bps=threshold_bps,
        crosses_threshold=crosses,
        engine=engine,
        suggestions=suggestions,
    )


def _seasonal_naive(series: pd.Series, horizon_minutes: int) -> float:
    """Same time yesterday + the trend of the last hour. Simple and honest."""
    points_per_day = 24 * 12                       # 5-min steps
    target = series.index[-1] + pd.Timedelta(minutes=horizon_minutes)
    same_time_yesterday = series.asof(target - pd.Timedelta(days=1))
    if np.isnan(same_time_yesterday):
        same_time_yesterday = float(series.iloc[-1])
    last_hour = series.iloc[-12:]
    trend = float(np.polyfit(np.arange(len(last_hour)), last_hour.values, 1)[0])
    steps = horizon_minutes // 5
    return max(0.0, same_time_yesterday + trend * steps)


def demo() -> None:
    """Offline test: 4 days of synthetic daily traffic, then forecast."""
    rng = np.random.default_rng(3)
    idx = pd.date_range("2026-11-22", periods=4 * 24 * 12, freq="5min",
                        tz="UTC")
    hour = idx.hour + idx.minute / 60
    traffic = (20e6 + 50e6 * np.maximum(0, np.sin((hour - 6) / 24 * 2 * np.pi))
               + rng.normal(0, 2e6, len(idx)))
    series = pd.Series(traffic, index=idx, name="traffic_bps")

    result = forecast(series, horizon_minutes=30, threshold_bps=80e6)
    print(f"engine       : {result.engine}")
    print(f"predicted    : {result.predicted_bps:,.0f} bps in 30 min")
    print(f"threshold    : {result.threshold_bps:,.0f} bps")
    print(f"crosses      : {result.crosses_threshold}")
    for s in result.suggestions:
        print(f"  suggestion : {s}")
    assert result.predicted_bps > 0
    print("demo OK: forecast produced")


if __name__ == "__main__":
    demo()
