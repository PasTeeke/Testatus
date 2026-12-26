#!/bin/bash
# Le service tente de démarrer mais échoue (répertoire de log inaccessible).
chown -R appsvc:appsvc /opt/monapp 2>/dev/null || true
nohup runuser -u appsvc -- python3 /opt/monapp/app.py >/tmp/app-start.log 2>&1 &
sleep 1
# Vérif : le service n'a pas pu démarrer
if ! pgrep -f "monapp/app.py" > /dev/null; then
    echo "[disk-full] service en échec (attendu)" >> /tmp/app-start.log
fi
