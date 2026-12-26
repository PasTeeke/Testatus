#!/bin/bash
mkdir -p /var/www/html; echo "<h1>Prod OK</h1>" > /var/www/html/index.html
cat > /etc/nginx/sites-available/default <<'CONF'
server { listen 80 default_server; root /var/www/html; index index.html; }
CONF
# PANNE : binaire + config principale nginx supprimés (simule un rm -rf malheureux).
rm -f /usr/sbin/nginx
rm -rf /etc/nginx/nginx.conf
