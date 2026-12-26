#!/bin/bash
chown appsvc:appsvc /opt/health.py 2>/dev/null || true
# Helper de (re)démarrage sous le bon compte, pour que le candidat relance
# proprement après avoir corrigé le port : « sudo health-restart ».
cat > /usr/local/bin/health-restart <<'H'
#!/bin/bash
pkill -f /opt/health.py 2>/dev/null; sleep 0.3
nohup runuser -u appsvc -- python3 /opt/health.py >/var/log/health.log 2>&1 &
echo "service health (re)démarré sous appsvc"
H
chmod +x /usr/local/bin/health-restart
/usr/local/bin/health-restart
