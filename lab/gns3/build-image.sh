#!/bin/sh
# Build the NetVision lab device image inside the GNS3 VM.
#
# Run this ON THE GNS3 VM (the Linux machine that runs your Docker nodes):
#   ssh gns3@<GNS3-VM-IP>          # password: gns3
#   sh build-image.sh
#
# It downloads the two files from the project repo, builds the image
# "netvision-node:latest" and lists it. Nothing else is needed.
set -e

RAW="https://raw.githubusercontent.com/abosalah-55git/netvision/main/lab/gns3/docker"
DIR="$HOME/netvision-node"

echo "==> working in $DIR"
mkdir -p "$DIR"
cd "$DIR"

if [ -f ./Dockerfile ] && [ -f ./start.sh ]; then
    echo "==> using the Dockerfile and start.sh sitting next to this script"
else
    echo "==> downloading Dockerfile and start.sh from the repo"
    curl -fsSL "$RAW/Dockerfile" -o Dockerfile
    curl -fsSL "$RAW/start.sh" -o start.sh
fi

if ! command -v docker >/dev/null 2>&1; then
    echo "!! docker is not installed on this machine."
    echo "   On the GNS3 VM it is preinstalled. If you are on another Linux host:"
    echo "   sudo apt-get update && sudo apt-get install -y docker.io"
    exit 1
fi

echo "==> building netvision-node:latest (takes 1-3 minutes)"
docker build -t netvision-node:latest .

echo "==> done. image list:"
docker images | grep netvision-node

echo
echo "Now open the GNS3 project 'NetVision-Company-Lab' and start all devices."
