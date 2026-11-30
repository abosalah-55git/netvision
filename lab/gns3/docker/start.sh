#!/bin/sh
# NetVision lab node bootstrap.
# Every NetVision device container runs this at boot; it configures itself from
# the environment variables stored in the GNS3 project, starts an SNMP agent
# (community "public", v2c) and then leaves a shell on the console.
set -u

HOST="${NV_HOSTNAME:-nv-node}"
ROLE="${NV_ROLE:-host}"
log() { echo "[nv] $*"; }

ip link set lo up 2>/dev/null

# ---- management interface (eth0) -----------------------------------------
if [ -n "${NV_MGMT_IP:-}" ]; then
    ip link set eth0 up 2>/dev/null
    ip addr add "$NV_MGMT_IP" dev eth0 2>/dev/null
    log "management $NV_MGMT_IP on eth0"
fi

# ---- routed interfaces ----------------------------------------------------
# NV_IFACES="eth1=10.10.0.253/30 eth2=10.10.1.254/24,10.20.0.254/24"
if [ -n "${NV_IFACES:-}" ]; then
    for spec in $NV_IFACES; do
        dev=${spec%%=*}
        addrs=${spec#*=}
        ip link set "$dev" up 2>/dev/null
        oldifs=$IFS
        IFS=','
        for a in $addrs; do
            ip addr add "$a" dev "$dev" 2>/dev/null
            log "iface $dev $a"
        done
        IFS=$oldifs
    done
fi

# ---- bridge / switch ------------------------------------------------------
# NV_BRIDGE="br0:eth1,eth2,eth3:10.10.1.1/24"
if [ -n "${NV_BRIDGE:-}" ]; then
    br=${NV_BRIDGE%%:*}
    rest=${NV_BRIDGE#*:}
    ports=${rest%%:*}
    svi=${rest#*:}
    ip link add name "$br" type bridge 2>/dev/null
    ip link set "$br" up 2>/dev/null
    oldifs=$IFS
    IFS=','
    for p in $ports; do
        ip link set "$p" up 2>/dev/null
        ip link set "$p" master "$br" 2>/dev/null
        log "bridge $br <- $p"
    done
    IFS=$oldifs
    if [ -n "$svi" ] && [ "$svi" != "$rest" ]; then
        ip addr add "$svi" dev "$br" 2>/dev/null
        log "svi $br $svi"
    fi
fi

# ---- forwarding + static routes ------------------------------------------
if [ "$ROLE" = "router" ]; then
    sysctl -w net.ipv4.ip_forward=1 >/dev/null 2>&1
    sysctl -w net.ipv4.conf.all.rp_filter=0 >/dev/null 2>&1
    sysctl -w net.ipv4.conf.default.rp_filter=0 >/dev/null 2>&1
fi

if [ -n "${NV_ROUTES:-}" ]; then
    oldifs=$IFS
    IFS='|'
    for r in $NV_ROUTES; do
        if ip route add $r 2>/dev/null; then
            log "route $r"
        else
            log "route FAILED: $r"
        fi
    done
    IFS=$oldifs
fi

# ---- SNMP agent ----------------------------------------------------------
if [ "${NV_SNMP:-1}" = "1" ]; then
    mkdir -p /etc/snmp /var/run
    cat > /etc/snmp/snmpd.conf <<EOF
# NetVision lab agent - read only, SNMP v2c, community "public"
agentaddress udp:161
rocommunity public default
sysLocation NetVision lab
sysContact admin@netvision.local
sysName $HOST
sysServices 72
EOF
    snmpd -f -Lo -C -c /etc/snmp/snmpd.conf &
    sleep 1
    log "snmpd running as $HOST (community public, v2c)"
fi

# ---- optional traffic so the NetVision charts move -----------------------
if [ -n "${NV_TRAFFIC_LISTEN:-}" ]; then
    ( while true; do
          nc -l -p 9999 >/dev/null 2>&1 || nc -l 9999 >/dev/null 2>&1
      done ) &
    log "traffic sink listening on tcp/9999"
fi
if [ -n "${NV_TRAFFIC_PEER:-}" ]; then
    ( while true; do
          dd if=/dev/zero bs=32k count=120 2>/dev/null | nc -w 1 "$NV_TRAFFIC_PEER" 9999 >/dev/null 2>&1
          sleep 2
      done ) &
    log "traffic generator towards $NV_TRAFFIC_PEER"
fi

log "ready: $HOST"
exec /bin/bash -i
