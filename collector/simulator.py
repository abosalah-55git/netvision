"""
NetVision - Demo Switch Simulator
==================================
Exposes the SAME metric names that prometheus/snmp_exporter produces for a real
switch (if_mib module), so the whole NetVision stack can run with zero hardware.

Metrics exposed (per fake interface):
  - ifHCInOctets   : bytes received   (counter, grows over time)
  - ifHCOutOctets  : bytes sent       (counter, grows over time)
  - ifOperStatus   : 1 = up, 2 = down (gauge)
  - sysUpTime      : seconds since "boot" (gauge)

Traffic pattern: a daily curve (busy in the evening, quiet at night)
+ noise + a random anomaly spike every once in a while, so Level 2
(anomaly detection) has something real to catch.
"""

import math
import random
import time

from prometheus_client import Gauge, start_http_server

PORT = 9100
DEVICE = "demo-switch"
INTERFACES = ["GigabitEthernet0/1", "GigabitEthernet0/2", "GigabitEthernet0/3"]

# Base rate per interface in bytes/second (roughly 20-60 Mbps).
BASE_RATES = {
    "GigabitEthernet0/1": 4_000_000,
    "GigabitEthernet0/2": 2_500_000,
    "GigabitEthernet0/3": 1_000_000,
}

# Gauges (used as ever-growing counters) so the exposed names are exactly
# ifHCInOctets / ifHCOutOctets, like snmp_exporter. A prometheus_client
# Counter would append the suffix _total and break every query.
in_octets = Gauge("ifHCInOctets", "Simulated bytes received (counter-like)",
                  ["instance", "source", "ifName"])
out_octets = Gauge("ifHCOutOctets", "Simulated bytes sent (counter-like)",
                   ["instance", "source", "ifName"])
oper_status = Gauge("ifOperStatus", "Simulated interface status (1=up, 2=down)",
                    ["instance", "source", "ifName"])
sys_up = Gauge("sysUpTime", "Simulated device uptime in seconds",
               ["instance", "source"])

boot_time = time.time()


def daily_factor() -> float:
    """0.2 (quiet night) .. 1.0 (evening peak), following a daily curve."""
    hour = time.localtime().tm_hour + time.localtime().tm_min / 60
    return 0.2 + 0.8 * (math.sin((hour - 6) / 24 * 2 * math.pi) + 1) / 2


def tick(interval: float = 10.0) -> None:
    """Advance all counters by one scrape interval."""
    for iface in INTERFACES:
        rate = BASE_RATES[iface] * daily_factor()
        rate *= random.uniform(0.85, 1.15)          # normal jitter

        # ~2% chance per tick of an anomaly burst (x6 traffic for one tick)
        if random.random() < 0.02:
            rate *= 6
            print(f"[simulator] anomaly burst on {iface}")

        in_octets.labels(instance=DEVICE, source="DEMO",
                         ifName=iface).inc(rate * interval)
        out_octets.labels(instance=DEVICE, source="DEMO",
                          ifName=iface).inc(rate * 0.6 * interval)
        oper_status.labels(instance=DEVICE, source="DEMO",
                           ifName=iface).set(1)
    sys_up.labels(instance=DEVICE, source="DEMO").set(time.time() - boot_time)


def main() -> None:
    start_http_server(PORT)
    print(f"[simulator] demo switch '{DEVICE}' exporting on :{PORT}")
    while True:
        tick()
        time.sleep(10)


if __name__ == "__main__":
    main()
