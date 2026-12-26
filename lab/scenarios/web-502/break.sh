#!/bin/bash
# nginx est configuré en reverse proxy vers un backend qui n'existe pas.
cat > /etc/nginx/sites-available/default <<'CONF'
server {
    listen 80 default_server;
    location / {
        proxy_pass http://127.0.0.1:8081;   # backend attendu ici
    }
}
CONF
# ... mais le backend n'est pas lancé -> 502. (Le candidat doit soit lancer un
# backend sur 8081, soit servir des fichiers statiques.) On laisse un site prêt.
mkdir -p /var/www/html && echo "<h1>OK - service rétabli</h1>" > /var/www/html/index.html
