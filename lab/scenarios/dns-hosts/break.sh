#!/bin/bash
# Un service local répond "pong" sur le port 80.
echo "pong" > /var/www/html/index.html 2>/dev/null || { mkdir -p /var/www/html; echo pong > /var/www/html/index.html; }
cat > /etc/nginx/sites-available/default <<'CONF'
server { listen 80 default_server; root /var/www/html; }
CONF
# Panne : /etc/hosts pointe api.interne.lab vers une mauvaise IP.
sed -i '/api.interne.lab/d' /etc/hosts
echo "10.255.255.1 api.interne.lab" >> /etc/hosts   # IP injoignable
