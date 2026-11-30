import sys, os
sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "ml"))
sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "collector"))
import numpy as np, pandas as pd, pytest
import anomaly, forecast, alerting
import simulator


def _series(n=48, spike=None):
    rng = np.random.default_rng(7)
    idx = pd.date_range("2026-11-25", periods=n, freq="h", tz="UTC")
    v = 30e6 + 20e6 * np.sin(np.arange(n) / 24 * 2 * np.pi) + rng.normal(0, 2e6, n)
    if spike is not None:
        v[spike] *= 6
    return pd.Series(v, index=idx, name="traffic_bps")


def test_build_features_columns():
    f = anomaly.build_features(_series())
    assert list(f.columns) == ["value", "diff", "hour_sin", "hour_cos"]


def test_build_features_time_encoding_range():
    f = anomaly.build_features(_series())
    assert f["hour_sin"].between(-1, 1).all() and f["hour_cos"].between(-1, 1).all()


def test_judge_before_train_raises():
    with pytest.raises(RuntimeError):
        anomaly.AnomalyDetector().judge(_series())


def test_detector_flags_spike():
    s = _series(spike=47)
    d = anomaly.AnomalyDetector(); d.train(s.iloc[:-1])
    assert d.judge(s).is_anomaly


def test_detector_accepts_normal_point():
    s = _series()
    d = anomaly.AnomalyDetector(); d.train(s)
    assert not d.judge(s.iloc[:30]).is_anomaly


def test_seasonal_naive_non_negative():
    idx = pd.date_range("2026-11-22", periods=4 * 288, freq="5min", tz="UTC")
    s = pd.Series(np.full(len(idx), 1e6), index=idx)
    assert forecast._seasonal_naive(s, 30) >= 0


def test_forecast_crosses_threshold_gives_suggestions():
    idx = pd.date_range("2026-11-22", periods=4 * 288, freq="5min", tz="UTC")
    s = pd.Series(np.full(len(idx), 90e6), index=idx)
    r = forecast.forecast(s, 30, threshold_bps=80e6)
    assert r.crosses_threshold and len(r.suggestions) == 4


def test_forecast_below_threshold_no_suggestions():
    idx = pd.date_range("2026-11-22", periods=4 * 288, freq="5min", tz="UTC")
    s = pd.Series(np.full(len(idx), 10e6), index=idx)
    r = forecast.forecast(s, 30, threshold_bps=80e6)
    assert (not r.crosses_threshold) and r.suggestions == []


def test_alert_channels_skipped_when_unconfigured(monkeypatch):
    for k in ["TELEGRAM_BOT_TOKEN", "TELEGRAM_CHAT_ID", "ALERT_EMAIL_TO", "SMTP_HOST", "SMTP_USER", "SMTP_PASS"]:
        monkeypatch.delenv(k, raising=False)
    assert alerting.send_telegram("x") is False
    assert alerting.send_email("s", "b") is False
    alerting.notify("x")


def test_simulator_daily_factor_range():
    assert 0.19 <= simulator.daily_factor() <= 1.01


def test_simulator_exposes_snmp_exporter_metric_names():
    from prometheus_client import generate_latest
    simulator.tick()
    names = {l.split("{")[0] for l in generate_latest().decode().splitlines()
             if l.startswith(("ifHC", "ifOper", "sysUpTime"))}
    assert {"ifHCInOctets", "ifHCOutOctets", "ifOperStatus", "sysUpTime"} <= names
    assert not any(n.endswith("_total") for n in names)
