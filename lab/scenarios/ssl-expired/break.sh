#!/bin/bash
# Générer un certificat, abîmé plus bas.
mkdir -p /etc/nginx/ssl /var/www/html
echo "<h1>Site HTTPS</h1>" > /var/www/html/index.html
openssl req -x509 -newkey rsa:2048 -nodes \
    -keyout /etc/nginx/ssl/server.key \
    -out /etc/nginx/ssl/server.crt \
    -days 1 \
    -subj "/CN=testatus.local" \
    -set_serial 1 \
    2>/dev/null
cat > /etc/nginx/sites-available/default << 'CONF'
server {
    listen 443 ssl;
    ssl_certificate     /etc/nginx/ssl/server.crt;
    ssl_certificate_key /etc/nginx/ssl/server.key;
    ssl_verify_client off;
    root /var/www/html;
    index index.html;
}
server {
    listen 80;
    return 301 https://$host$request_uri;
}
CONF
# PANNE : certificat abîmé au milieu, nginx refuse de démarrer.
sed -i '5s/.*/CERTIFICAT ABIME/' /etc/nginx/ssl/server.crt
chown www-data:www-data /etc/nginx/ssl/server.crt /etc/nginx/ssl/server.key
chmod 640 /etc/nginx/ssl/server.key
