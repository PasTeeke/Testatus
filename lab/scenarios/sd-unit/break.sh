#!/bin/bash
mkdir -p /var/www/html; echo "<h1>OK</h1>" > /var/www/html/index.html
# Un vrai binaire de service : nginx en avant-plan.
cat > /etc/systemd/system/siteweb.service <<'UNIT'
[Unit]
Description=Site web interne
After=network.target
[Service]
# PANNE : chemin d'exécutable erroné (nginx n'est pas là).
ExecStart=/usr/bin/nginx-server -g "daemon off;"
Restart=on-failure
[Install]
WantedBy=multi-user.target
UNIT
systemctl daemon-reload
systemctl enable siteweb.service 2>/dev/null || true
systemctl start siteweb.service 2>/dev/null || true
