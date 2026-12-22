#!/bin/sh
# Starts this VI-DINO server with server/server.cfg. The port is in that file (endpoint_add_udp and
# endpoint_add_tcp, 7788): open it for UDP and TCP. Ctrl+C stops the server. Extra flags go to vidino-server,
# for example: ./start.sh --name "My server"
cd "$(dirname "$0")" || exit 1
exec ./vidino-server --cfg server/server.cfg "$@"
