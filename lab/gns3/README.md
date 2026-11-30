# NetVision Company Lab — GNS3 project (two branches)

مختصر بالعربي: الملف ده فيه مشروع GNS3 جاهز لشركة بفرعين (المقر الرئيسي + فرع تاني) متوصلين بخط WAN،
وكل الأجهزة فيه بتتكلم SNMP (community = public, v2c) على شبكة إدارة 192.168.56.0/24،
عشان منصة NetVision تقرا منها بيانات حقيقية وتتحول لـ LIVE.
محتاج خطوتين بس: تبني صورة الأجهزة (أمر واحد على الـ GNS3 VM)، وتستورد ملف المشروع.

Everything runs on components that ship with GNS3 itself: Docker (Linux) nodes, the built-in
Ethernet switch, VPCS hosts and a Cloud node. **No Cisco IOS / IOSv / c7200 image is needed.**

---

## 1. What you need

| Item | Notes |
|---|---|
| GNS3 2.2.x (app) | Windows app is fine |
| GNS3 VM (2.2.x) | Required: Docker nodes run on the GNS3 VM. Same version as the app. |
| Internet inside the GNS3 VM | Only while building the node image (it installs packages with apt) |
| Nothing else | No router images, no licenses |

## 2. Build the device image (once, ~2 minutes)

Every network device in the lab is a small Ubuntu container with net-snmp inside.
Build it inside the GNS3 VM:

```sh
ssh gns3@<GNS3-VM-IP>        # default password: gns3
sh build-image.sh
```

`build-image.sh` downloads `Dockerfile` and `start.sh` from
`https://github.com/abosalah-55git/netvision/tree/main/lab/gns3/docker`, builds the image
`netvision-node:latest` and prints it. If you would rather do it by hand:

```sh
git clone https://github.com/abosalah-55git/netvision
cd netvision/lab/gns3/docker
docker build -t netvision-node:latest .
```

If `docker` is missing on that machine: `sudo apt-get update && sudo apt-get install -y docker.io`.

## 3. Open the project

**Route A (recommended).** GNS3 → `File ▸ Import portable project…` → pick
`NetVision-Company-Lab.gns3project`.

**Route B (if the import complains).** Unzip `NetVision-Company-Lab-folder.zip`, then copy the
folder `NetVision-Company-Lab` into your GNS3 projects directory
(`C:\Users\<you>\GNS3\projects\` on Windows), then `File ▸ Open project`.

The project is named **NetVision-Company-Lab** and holds 19 nodes: 12 pollable devices,
5 VPCS hosts, 1 management switch, 1 Cloud node.

## 4. Point the Cloud node at your host-only adapter

The Cloud node `CLOUD-HOSTONLY` is what makes the lab reachable from your PC (that is how
Prometheus/snmp_exporter polls it). It is pre-wired to **eth1** of the GNS3 VM, which is the
host-only adapter in the standard GNS3 VM setup (192.168.56.101).

If your VM differs: in the GNS3 VM run `ip -4 addr`, find the NIC that holds `192.168.56.x`,
then in GNS3 right-click the Cloud node → `Configure ▸ Edit` → tick that interface.
On the Windows side, the matching adapter is **VirtualBox Host-Only Ethernet Adapter**
(usually `192.168.56.1`).

## 5. Start it and check it

1. `Ctrl+A` → start all devices. First boot of the 12 containers takes 60–90 seconds.
2. Each container console prints `[nv] ... ready: <NAME>` when it is configured.
3. From Windows: `ping 192.168.56.11` (FW-EDGE-01) and `ping 192.168.56.21` (ACCESS-SW-05).
4. From the GNS3 VM, check SNMP by hand:

```sh
snmpwalk -v2c -c public 192.168.56.12 1.3.6.1.2.1.1.5.0     # sysName -> CORE-RTR-01
snmpwalk -v2c -c public 192.168.56.12 1.3.6.1.2.1.2.2.1.10   # ifHCInOctets, the counter NetVision reads
```

(`snmp` tools may need `sudo apt-get install -y snmp` on the VM. The image itself already has them:
`docker exec -it <container> snmpwalk -v2c -c public 127.0.0.1 1.3.6.1.2.1.1.5.0`.)

## 6. Connect it to the NetVision platform

The console reads SNMP through Prometheus → snmp_exporter. Use the file
`prometheus-lab.yml` from this folder (it lists all 12 lab devices and keeps the demo + ML jobs):

```sh
cp prometheus-lab.yml  <netvision>/prometheus/prometheus.yml
cd <netvision>
docker compose restart prometheus snmp_exporter
```

Then check:

* `http://localhost:9090/targets` → job **snmp** shows 12 targets, all **UP**
  (first scrape can take 15–30 s; a target that stays DOWN is usually a wrong Cloud interface or a
  container that has not finished booting).
* `http://localhost:8081` → log in `admin / netvision` → the banner must read **LIVE**, and the
  Overview RX/TX curve must move.

The `instance` label of every target is deliberately set to the device's **inventory IP**
(`10.10.0.1`, `10.20.0.10`, …) and not to its 192.168.56.x management address. That is what makes
the console map live samples onto the right device instead of only showing a total.

## 7. IP plan

### Management / SNMP network — 192.168.56.0/24 (polled by Prometheus)

| Device | Role | Mgmt IP | Inventory IP |
|---|---|---|---|
| FW-EDGE-01 | edge firewall (HQ) | 192.168.56.11 | 10.10.0.254 |
| CORE-RTR-01 | HQ core router | 192.168.56.12 | 10.10.0.1 |
| DIST-RTR-02 | HQ distribution / WAN router | 192.168.56.13 | 10.10.0.2 |
| CORE-SW-01 | HQ core switch (bridge) | 192.168.56.14 | 10.10.1.1 |
| DIST-SW-02 | HQ access/distribution switch | 192.168.56.15 | 10.10.1.2 |
| SRV-DC-01 | domain controller | 192.168.56.16 | 10.20.0.10 |
| SRV-WEB-01 | web server | 192.168.56.17 | 10.20.0.20 |
| SRV-DB-01 | database server | 192.168.56.18 | 10.20.0.30 |
| SRV-BACKUP-01 | backup server | 192.168.56.19 | 10.20.0.40 |
| EDGE-RTR-03 | branch 2 edge router | 192.168.56.20 | 10.40.0.1 |
| ACCESS-SW-05 | branch 2 access switch | 192.168.56.21 | 10.50.0.2 |
| AP-FLOOR2-01 | branch 2 access point | 192.168.56.22 | 10.50.1.10 |

### Data plane

| Segment | Subnet | Gateways / addresses |
|---|---|---|
| HQ firewall ↔ core | 10.10.0.252/30 | FW-EDGE-01 .254, CORE-RTR-01 .253 |
| HQ core ↔ distribution | 10.10.0.0/30 | CORE-RTR-01 .1, DIST-RTR-02 .2 |
| Switching / management VLAN | 10.10.1.0/24 | CORE-SW-01 .1, DIST-SW-02 .2, gateway CORE-RTR-01 .254 |
| Server room | 10.20.0.0/24 | .10 .20 .30 .40, gateway .254 (CORE-RTR-01) |
| HQ users | 10.30.0.0/24 | gateway DIST-RTR-02 .1, PCs .11 / .12 |
| WAN HQ ↔ branch 2 | 10.40.0.0/30 | EDGE-RTR-03 .1, DIST-RTR-02 .2 |
| Branch 2 users | 10.50.0.0/24 | gateway EDGE-RTR-03 .1, ACCESS-SW-05 .2, PCs .11 / .12 |
| Branch 2 WiFi | 10.50.1.0/24 | AP-FLOOR2-01 .10, gateway EDGE-RTR-03 .254, PC .21 |

Routing is static: HQ default route goes FW-EDGE-01 → CORE-RTR-01 → DIST-RTR-02, and
DIST-RTR-02 reaches branch 2 through the 10.40.0.0/30 WAN link. EDGE-RTR-03 sends everything
else back over the WAN. Both directions are configured, so `ping 10.50.0.11` from SRV-WEB-01
works out of the box.

### Nodes and ports

| Device | Ports (in order) |
|---|---|
| FW-EDGE-01 | eth0 mgmt, eth1 → CORE-RTR-01, eth2 spare (future ISP) |
| CORE-RTR-01 | eth0 mgmt, eth1 → FW, eth2 → DIST-RTR-02, eth3 → CORE-SW-01 |
| DIST-RTR-02 | eth0 mgmt, eth1 → CORE-RTR-01, eth2 → EDGE-RTR-03 (WAN), eth3 → DIST-SW-02 |
| CORE-SW-01 | eth0 mgmt, eth1 → CORE-RTR-01, eth2 → DIST-SW-02, eth3–6 → the four servers |
| DIST-SW-02 | eth0 mgmt, eth1 → CORE-SW-01, eth2 → DIST-RTR-02, eth3–4 → HQ PCs |
| EDGE-RTR-03 | eth0 mgmt, eth1 → DIST-RTR-02 (WAN), eth2 → ACCESS-SW-05 |
| ACCESS-SW-05 | eth0 mgmt, eth1 → EDGE-RTR-03, eth2 → AP, eth3–4 → branch PCs |
| AP-FLOOR2-01 | eth0 mgmt, eth1 → ACCESS-SW-05, eth2 → WiFi PC |

## 8. SNMP configuration on every device

Written by `/opt/nv/start.sh` at boot:

```
agentaddress udp:161
rocommunity public default
sysName <DEVICE NAME>          # so the console sees the real device name
```

Same community and version the platform's `snmp_exporter` uses (`auth: public_v2`,
`module: if_mib`). Nothing to type by hand.

## 9. Troubleshooting

| Symptom | Fix |
|---|---|
| Nodes show a red icon / "image not found" | the image is not built yet (step 2), or GNS3 is using a different compute: `Edit ▸ Preferences ▸ Server ▸ GNS3 VM` |
| Container boots but has no IPs | open its console; the `[nv]` lines show which step failed. `eth1` etc. only exist when a link is connected |
| `ping 192.168.56.x` fails from Windows | the Cloud node points at the wrong VM NIC (step 4), or the Windows host-only adapter is not on 192.168.56.0/24 |
| Prometheus targets stay DOWN | `docker compose logs snmp_exporter`; check `snmpwalk` from the VM first |
| Console stays on REAL DATASET | no fresh samples: at least one target must be UP for the bridge to switch to LIVE |
| Everything is slow | 12 containers need ~1.5 GB RAM on the GNS3 VM; give the VM 4 GB |

## 10. What is live and what is not

* **Live from the lab:** interface counters (`ifHCInOctets` / `ifHCOutOctets` → RX/TX per device),
  interface status, uptime, device names.
* **Still recorded/derived:** CPU, memory and latency are not in the if_mib module; the console keeps
  showing those from the recorded dataset. That is the honest label you see in the banner.
* The `NV_TRAFFIC_*` variables on SRV-WEB-01 and SRV-DB-01 make them exchange real traffic, so the
  charts move without you doing anything. Remove them in the node settings if you want a quiet lab.
