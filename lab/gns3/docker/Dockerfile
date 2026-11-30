# NetVision lab device image
# A tiny Ubuntu with iproute2 (interfaces, routes, bridges) and net-snmp, so every
# node in the NetVision GNS3 lab can be polled by the NetVision collector.
FROM ubuntu:22.04

ENV DEBIAN_FRONTEND=noninteractive

RUN apt-get update && apt-get install -y --no-install-recommends \
        snmpd snmp iproute2 iputils-ping iputils-arping netcat-openbsd \
        procps curl bash tcpdump \
    && rm -rf /var/lib/apt/lists/*

COPY start.sh /opt/nv/start.sh
RUN chmod +x /opt/nv/start.sh

CMD ["/opt/nv/start.sh"]
