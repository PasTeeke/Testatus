#!/bin/bash
# Service applicatif exécuté sous un compte dédié non privilégié (pas root).
chown -R appsvc:appsvc /opt/monapp 2>/dev/null || true
nohup runuser -u appsvc -- python3 /opt/monapp/app.py >/var/log/monapp.log 2>&1 &
