#!/usr/bin/env python3
"""Generate the NetVision two-branch GNS3 lab (project file + docs + node image)."""
import json, os, uuid, zipfile, shutil

OUT = os.path.dirname(os.path.abspath(__file__))
PROJ_NAME = "NetVision-Company-Lab"
PROJ_ID = str(uuid.uuid4())
IMAGE = "netvision-node:latest"
START_CMD = "/opt/nv/start.sh"

def uid():
    return str(uuid.uuid4())

# ---------------------------------------------------------------- node table
# (name, kind, x, y, adapters, env, startup_script)
D = []  # docker devices
V = []  # vpcs
def dev(name, x, y, adapters, env):
    D.append(dict(name=name, x=x, y=y, adapters=adapters, env=env))
def pc(name, x, y, script):
    V.append(dict(name=name, x=x, y=y, script=script))

dev("FW-EDGE-01", -900, -400, 3, {
    "NV_ROLE": "router", "NV_HOSTNAME": "FW-EDGE-01",
    "NV_MGMT_IP": "192.168.56.11/24",
    "NV_IFACES": "eth1=10.10.0.254/30",
    "NV_ROUTES": "10.0.0.0/8 via 10.10.0.253",
})
dev("CORE-RTR-01", -700, -400, 4, {
    "NV_ROLE": "router", "NV_HOSTNAME": "CORE-RTR-01",
    "NV_MGMT_IP": "192.168.56.12/24",
    "NV_IFACES": "eth1=10.10.0.253/30 eth2=10.10.0.1/30 eth3=10.10.1.254/24,10.20.0.254/24",
    "NV_ROUTES": "default via 10.10.0.254|10.20.0.0/24 via 10.10.1.1|10.30.0.0/24 via 10.10.0.2|10.40.0.0/30 via 10.10.0.2|10.50.0.0/24 via 10.10.0.2|10.50.1.0/24 via 10.10.0.2",
})
dev("DIST-RTR-02", -500, -400, 4, {
    "NV_ROLE": "router", "NV_HOSTNAME": "DIST-RTR-02",
    "NV_MGMT_IP": "192.168.56.13/24",
    "NV_IFACES": "eth1=10.10.0.2/30 eth2=10.40.0.2/30 eth3=10.30.0.1/24",
    "NV_ROUTES": "default via 10.10.0.1|10.20.0.0/24 via 10.10.0.1|10.10.1.0/24 via 10.10.0.1|10.10.0.252/30 via 10.10.0.1|10.50.0.0/24 via 10.40.0.1|10.50.1.0/24 via 10.40.0.1",
})
dev("CORE-SW-01", -700, -200, 7, {
    "NV_ROLE": "switch", "NV_HOSTNAME": "CORE-SW-01",
    "NV_MGMT_IP": "192.168.56.14/24",
    "NV_BRIDGE": "br0:eth1,eth2,eth3,eth4,eth5,eth6:10.10.1.1/24",
    "NV_ROUTES": "default via 10.10.1.254",
})
dev("DIST-SW-02", -500, -200, 5, {
    "NV_ROLE": "switch", "NV_HOSTNAME": "DIST-SW-02",
    "NV_MGMT_IP": "192.168.56.15/24",
    "NV_BRIDGE": "br0:eth1,eth2,eth3,eth4:10.10.1.2/24",
    "NV_ROUTES": "default via 10.10.1.254",
})
dev("SRV-DC-01", -900, -60, 2, {
    "NV_ROLE": "host", "NV_HOSTNAME": "SRV-DC-01",
    "NV_MGMT_IP": "192.168.56.16/24",
    "NV_IFACES": "eth1=10.20.0.10/24",
    "NV_ROUTES": "default via 10.20.0.254",
    "NV_TRAFFIC_LISTEN": "1",
})
dev("SRV-WEB-01", -780, -60, 2, {
    "NV_ROLE": "host", "NV_HOSTNAME": "SRV-WEB-01",
    "NV_MGMT_IP": "192.168.56.17/24",
    "NV_IFACES": "eth1=10.20.0.20/24",
    "NV_ROUTES": "default via 10.20.0.254",
    "NV_TRAFFIC_LISTEN": "1",
    "NV_TRAFFIC_PEER": "10.20.0.30",
})
dev("SRV-DB-01", -660, -60, 2, {
    "NV_ROLE": "host", "NV_HOSTNAME": "SRV-DB-01",
    "NV_MGMT_IP": "192.168.56.18/24",
    "NV_IFACES": "eth1=10.20.0.30/24",
    "NV_ROUTES": "default via 10.20.0.254",
    "NV_TRAFFIC_LISTEN": "1",
    "NV_TRAFFIC_PEER": "10.20.0.20",
})
dev("SRV-BACKUP-01", -540, -60, 2, {
    "NV_ROLE": "host", "NV_HOSTNAME": "SRV-BACKUP-01",
    "NV_MGMT_IP": "192.168.56.19/24",
    "NV_IFACES": "eth1=10.20.0.40/24",
    "NV_ROUTES": "default via 10.20.0.254",
})
dev("EDGE-RTR-03", 300, -400, 3, {
    "NV_ROLE": "router", "NV_HOSTNAME": "EDGE-RTR-03",
    "NV_MGMT_IP": "192.168.56.20/24",
    "NV_IFACES": "eth1=10.40.0.1/30 eth2=10.50.0.1/24,10.50.1.254/24",
    "NV_ROUTES": "default via 10.40.0.2|10.10.0.0/8 via 10.40.0.2|10.20.0.0/24 via 10.40.0.2",
})
dev("ACCESS-SW-05", 300, -200, 5, {
    "NV_ROLE": "switch", "NV_HOSTNAME": "ACCESS-SW-05",
    "NV_MGMT_IP": "192.168.56.21/24",
    "NV_BRIDGE": "br0:eth1,eth2,eth3,eth4:10.50.0.2/24",
    "NV_ROUTES": "default via 10.50.0.1",
})
dev("AP-FLOOR2-01", 300, -60, 3, {
    "NV_ROLE": "switch", "NV_HOSTNAME": "AP-FLOOR2-01",
    "NV_MGMT_IP": "192.168.56.22/24",
    "NV_BRIDGE": "br0:eth1,eth2:10.50.1.10/24",
    "NV_ROUTES": "default via 10.50.1.254",
})

pc("PC-HQ-01", -360, -200, "ip 10.30.0.11/24 10.30.0.1\n")
pc("PC-HQ-02", -260, -200, "ip 10.30.0.12/24 10.30.0.1\n")
pc("PC-BR-01", 480, -200, "ip 10.50.0.11/24 10.50.0.1\n")
pc("PC-BR-02", 580, -200, "ip 10.50.0.12/24 10.50.0.1\n")
pc("PC-WIFI-01", 480, -60, "ip 10.50.1.21/24 10.50.1.254\n")

LABEL_STYLE = "font-family: TypeWriter;font-size: 10;font-weight: bold;fill: #000000;fill-opacity: 1.0;"

nodes = []
ids = {}
console = 5000

def label(name, x=20, y=-25):
    return {"rotation": 0, "style": LABEL_STYLE, "text": name, "x": x, "y": y}

for d in D:
    nid = uid()
    ids[d["name"]] = nid
    env = "\n".join("%s=%s" % (k, v) for k, v in d["env"].items())
    nodes.append({
        "compute_id": "vm",
        "console": console,
        "console_type": "telnet",
        "label": label(d["name"]),
        "name": d["name"],
        "node_id": nid,
        "node_type": "docker",
        "port_name_format": "Ethernet{0}",
        "port_segment_size": 0,
        "first_port_name": None,
        "properties": {
            "adapters": d["adapters"],
            "image": IMAGE,
            "start_command": START_CMD,
            "environment": env,
            "console_type": "telnet",
            "console_resolution": "1024x768",
            "console_http_port": 80,
            "console_http_path": "/",
        },
        "symbol": ":/symbols/docker_guest.svg",
        "x": d["x"], "y": d["y"], "z": 1,
    })
    console += 1

for p in V:
    nid = uid()
    ids[p["name"]] = nid
    nodes.append({
        "compute_id": "vm",
        "console": console,
        "console_type": "telnet",
        "label": label(p["name"], 18, -25),
        "name": p["name"],
        "node_id": nid,
        "node_type": "vpcs",
        "port_name_format": "Ethernet{0}",
        "port_segment_size": 0,
        "first_port_name": None,
        "properties": {"startup_script": p["script"]},
        "symbol": ":/symbols/vpcs_guest.svg",
        "x": p["x"], "y": p["y"], "z": 1,
    })
    console += 1

# management switch (built-in)
mgmt_ports = [{"name": "Ethernet%d" % i, "port_number": i, "type": "access", "vlan": 1} for i in range(16)]
mgmt_id = uid()
ids["MGMT-SW"] = mgmt_id
nodes.append({
    "compute_id": "vm",
    "console": None,
    "console_type": "none",
    "label": label("MGMT-SW"),
    "name": "MGMT-SW",
    "node_id": mgmt_id,
    "node_type": "ethernet_switch",
    "port_name_format": "Ethernet{0}",
    "port_segment_size": 0,
    "first_port_name": None,
    "properties": {"ports_mapping": mgmt_ports},
    "symbol": ":/symbols/ethernet_switch.svg",
    "x": 0, "y": -760, "z": 1,
})

# cloud node: host-only NIC of the GNS3 VM
cloud_id = uid()
ids["CLOUD-HOSTONLY"] = cloud_id
nodes.append({
    "compute_id": "vm",
    "console": None,
    "console_type": "none",
    "label": label("Host-only (VM NIC)"),
    "name": "CLOUD-HOSTONLY",
    "node_id": cloud_id,
    "node_type": "cloud",
    "port_name_format": "Ethernet{0}",
    "port_segment_size": 0,
    "first_port_name": None,
    "properties": {
        "interfaces": [],
        "ports_mapping": [
            {"interface": "eth0", "name": "Ethernet0 (eth0)", "port_number": 0, "type": "tap"},
            {"interface": "eth1", "name": "Ethernet1 (eth1)", "port_number": 1, "type": "tap"},
        ],
    },
    "symbol": ":/symbols/cloud.svg",
    "x": 300, "y": -760, "z": 1,
})

# ------------------------------------------------------------------- links
links = []
def link(a, a_adapter, a_port, b, b_adapter, b_port, a_label="", b_label=""):
    links.append({
        "filters": {},
        "link_id": uid(),
        "link_style": {},
        "nodes": [
            {"adapter_number": a_adapter, "label": label(a_label, 37, 55), "node_id": ids[a], "port_number": a_port},
            {"adapter_number": b_adapter, "label": label(b_label, 36, -24), "node_id": ids[b], "port_number": b_port},
        ],
        "suspend": False,
    })

# management plane: every docker device eth0 -> MGMT-SW port
mgmt_map = [("FW-EDGE-01", 1), ("CORE-RTR-01", 2), ("DIST-RTR-02", 3), ("CORE-SW-01", 4),
            ("DIST-SW-02", 5), ("SRV-DC-01", 6), ("SRV-WEB-01", 7), ("SRV-DB-01", 8),
            ("SRV-BACKUP-01", 9), ("EDGE-RTR-03", 10), ("ACCESS-SW-05", 11), ("AP-FLOOR2-01", 12)]
for name, port in mgmt_map:
    link(name, 0, 0, "MGMT-SW", 0, port, "eth0", "Ethernet%d" % port)
link("MGMT-SW", 0, 0, "CLOUD-HOSTONLY", 0, 1, "Ethernet0", "Ethernet1 (eth1)")

# data plane
link("FW-EDGE-01", 1, 0, "CORE-RTR-01", 1, 0, "eth1", "eth1")
link("CORE-RTR-01", 2, 0, "DIST-RTR-02", 1, 0, "eth2", "eth1")
link("CORE-RTR-01", 3, 0, "CORE-SW-01", 1, 0, "eth3", "eth1")
link("CORE-SW-01", 2, 0, "DIST-SW-02", 1, 0, "eth2", "eth1")
link("DIST-SW-02", 2, 0, "DIST-RTR-02", 3, 0, "eth2", "eth3")
link("CORE-SW-01", 3, 0, "SRV-DC-01", 1, 0, "eth3", "eth1")
link("CORE-SW-01", 4, 0, "SRV-WEB-01", 1, 0, "eth4", "eth1")
link("CORE-SW-01", 5, 0, "SRV-DB-01", 1, 0, "eth5", "eth1")
link("CORE-SW-01", 6, 0, "SRV-BACKUP-01", 1, 0, "eth6", "eth1")
link("DIST-SW-02", 3, 0, "PC-HQ-01", 0, 0, "eth3", "Ethernet0")
link("DIST-SW-02", 4, 0, "PC-HQ-02", 0, 0, "eth4", "Ethernet0")
link("DIST-RTR-02", 2, 0, "EDGE-RTR-03", 1, 0, "eth2 (WAN)", "eth1 (WAN)")
link("EDGE-RTR-03", 2, 0, "ACCESS-SW-05", 1, 0, "eth2", "eth1")
link("ACCESS-SW-05", 2, 0, "AP-FLOOR2-01", 1, 0, "eth2", "eth1")
link("ACCESS-SW-05", 3, 0, "PC-BR-01", 0, 0, "eth3", "Ethernet0")
link("ACCESS-SW-05", 4, 0, "PC-BR-02", 0, 0, "eth4", "Ethernet0")
link("AP-FLOOR2-01", 2, 0, "PC-WIFI-01", 0, 0, "eth2", "Ethernet0")

# ------------------------------------------------------------------ drawings
drawings = []
def text(svg, x, y, z=2):
    drawings.append({"drawing_id": uid(), "locked": False, "rotation": 0, "svg": " %s " % svg, "x": x, "y": y, "z": z})

text("HQ - CAIRO (BRANCH 1)", -900, -470)
text("HQ users 10.30.0.0/24", -360, -260)
text("Servers 10.20.0.0/24", -900, -120)
text("Switching 10.10.1.0/24", -700, -250)
text("WAN 10.40.0.0/30", -100, -420)
text("BRANCH 2 - ALEXANDRIA", 300, -470)
text("Branch users 10.50.0.0/24", 480, -260)
text("WiFi 10.50.1.0/24", 480, -120)
text("MANAGEMENT / SNMP NETWORK 192.168.56.0/24", -450, -820)

project = {
    "auto_close": True,
    "auto_open": False,
    "auto_start": False,
    "drawing_grid_size": 25,
    "grid_size": 75,
    "name": PROJ_NAME,
    "project_id": PROJ_ID,
    "revision": 9,  # GNS3 2.2.x file format revision; <5 triggers the legacy 1.3 converter (KeyError: platform)
    "scene_height": 1400,
    "scene_width": 2200,
    "show_grid": False,
    "show_interface_labels": True,
    "show_layers": False,
    "snap_to_grid": False,
    "supplier": None,
    "topology": {"computes": [], "drawings": drawings, "links": links, "nodes": nodes},
    "type": "topology",
    "variables": None,
    "version": "2.2.61",
    "zoom": 100,
}

proj_dir = os.path.join(OUT, PROJ_NAME)
os.makedirs(os.path.join(proj_dir, "project-files"), exist_ok=True)
with open(os.path.join(proj_dir, PROJ_NAME + ".gns3"), "w") as f:
    json.dump(project, f, indent=4, sort_keys=True)

# portable import file: project.gns3 must sit at the archive root
portable = os.path.join(OUT, PROJ_NAME + ".gns3project")
with zipfile.ZipFile(portable, "w", zipfile.ZIP_DEFLATED) as z:
    z.write(os.path.join(proj_dir, PROJ_NAME + ".gns3"), "project.gns3")
    z.writestr("project-files/.keep", "")

# zip of the plain project folder (manual route)
shutil.make_archive(os.path.join(OUT, PROJ_NAME + "-folder"), "zip", root_dir=OUT, base_dir=PROJ_NAME)

print("nodes:", len(nodes), "links:", len(links))
print("project:", os.path.join(proj_dir, PROJ_NAME + ".gns3"))
print("portable:", portable)
