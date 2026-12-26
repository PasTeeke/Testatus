#!/bin/bash
service cron start 2>/dev/null || cron 2>/dev/null || true
# Démarrage du processus gourmand sous appsvc (non-root).
nohup runuser -u appsvc -- /usr/local/bin/cruncher.sh >/dev/null 2>&1 &
