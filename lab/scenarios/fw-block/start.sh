#!/bin/bash
chown appsvc:appsvc /opt/api.py 2>/dev/null || true
nohup runuser -u appsvc -- python3 /opt/api.py >/var/log/api.log 2>&1 &
