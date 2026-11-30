# NetVision

نظام مراقبة الشبكات والتنبؤ بمشاكلها قبل حدوثها.
Network monitoring web console + Isolation Forest anomaly detection + Prophet forecasting.

## Quick start

Requirements: Docker Desktop (WSL2 on Windows) and Git.

```bash
git clone https://github.com/abosalah-55git/netvision.git
cd netvision
docker compose up -d --build
```

Get later changes with `git pull` then `docker compose up -d --build`.

Port note: the console is published on host port **8081** (container port 8080),
because 8080 is often taken on Windows machines. To change it, edit the
`"8081:8080"` line of the `webui` service in `docker-compose.yml`.


```bash
docker compose up -d
# NetVision console: http://localhost:8081   (sign in: admin / netvision, viewer / netvision)
# Grafana:           http://localhost:3000   (admin / netvision)
# Prometheus:        http://localhost:9090
# ML metrics:        http://localhost:8000/metrics
```

Open http://localhost:8081 and sign in. Data source badge, in priority order:

- **LIVE**: real SNMP samples from your devices (GNS3 lab or hardware) via Prometheus.
- **REAL DATASET** (default until the lab reports): real recorded public data
  (NAB, AWS CloudWatch EC2 CPU utilization and network-in, see
  `webui/data/nab/SOURCE.md`) replayed through the console. It is recorded data,
  not live. Memory, latency, packet loss and TX are not in that dataset and read 0.
  Network-in is scaled linearly to a 600 Mbps peak; CPU is unscaled.
- **DEMO MODE**: synthetic simulation, only with `NV_SOURCE=demo`.

## Real devices (GNS3 lab or hardware)

1. Enable SNMP v2c on the device (any vendor — Cisco IOSv, FRR, OpenWrt,
   net-snmp on Linux all work).
2. Put the device IP under the `snmp` job targets in
   `prometheus/prometheus.yml`. To match a fleet card in the console, use the
   same IP shown on the card (e.g. 10.10.0.1), or edit the fleet in
   `webui/simulator.py` to your lab's names/IPs.
3. `docker compose up -d` again. The console picks the device up within 15s
   and marks it LIVE.

## Console pages

Login (JWT, admin vs viewer roles) -> Overview dashboard, Live monitoring,
Network topology, Devices, Predictive analytics (least-squares forecast +
time-to-threshold), Anomaly detection (explainable Z-score rolling baseline),
Root cause analysis (R1-R4 correlation rules with evidence), Alerts &
incidents (acknowledge / resolve), Reports (availability, performance,
traffic, anomalies, incidents, predictive - PDF via print, CSV export),
System settings (data source, collector contract, detector rules, accounts).

## Structure

- `webui/`     - the NetVision web console (FastAPI + vanilla JS SPA)
- `collector/` - demo switch simulator (same metric names as snmp_exporter)
- `prometheus/` - scrape config (real devices + simulator + ML service)
- `grafana/`   - auto-provisioned datasource and NetVision dashboard
- `ml/`        - Isolation Forest anomaly detection, Prophet forecasting, Telegram/email alerts
- `docs/`      - full documentation (Arabic) mirrored from the Notion project space
