#!/bin/bash
# Trois causes à la suite :
# 1. l'application est arrêtée, son disque de travail (/var/spool/boutique) est plein ;
# 2. la place est prise par un fichier effacé qu'un export garde ouvert : du ne le montre pas ;
# 3. cron remet chaque minute un vieux modèle Nginx, avec un mauvais port.
# Les fichiers créés ici sont lus par le candidat : aucun commentaire ne doit donner la réponse.
mkdir -p /opt/boutique /var/log/boutique /srv/modeles /var/spool/boutique
chown appsvc:appsvc /var/log/boutique /var/spool/boutique

cat > /opt/boutique/app.py <<'PY'
import http.server, logging, sys
logging.basicConfig(filename="/var/log/boutique/app.log", level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
CACHE = "/var/spool/boutique/catalogue.cache"
try:
    with open(CACHE, "wb") as f:
        f.write(b"\0" * 16 * 1024 * 1024)
except OSError as e:
    logging.error("écriture de %s impossible : %s", CACHE, e.strerror)
    sys.exit(1)
class Boutique(http.server.BaseHTTPRequestHandler):
    def do_GET(self):
        self.send_response(200); self.end_headers(); self.wfile.write(b"Boutique ouverte\n")
    def log_message(self, *args): pass
http.server.ThreadingHTTPServer.allow_reuse_address = True
server = http.server.ThreadingHTTPServer(("127.0.0.1", 9000), Boutique)
logging.info("boutique en écoute sur 127.0.0.1:9000")
server.serve_forever()
PY

cat > /opt/boutique/export_commandes.py <<'PY'
import os, time
path = "/var/spool/boutique/export.csv"
f = open(path, "wb", buffering=0)
os.unlink(path)
line = b"2026-01-01;commande;0000;en attente\n" * 1820
while True:
    try:
        f.write(line)
    except OSError:
        time.sleep(1)
PY

cat > /etc/init.d/boutique <<'SH'
#!/bin/bash
### BEGIN INIT INFO
# Provides:          boutique
# Required-Start:    $network
# Required-Stop:     $network
# Default-Start:     2 3 4 5
# Default-Stop:      0 1 6
# Short-Description: Application de la boutique
### END INIT INFO
running(){ pgrep -u appsvc -f /opt/boutique/app.py >/dev/null; }
case "$1" in
  start)
    running && { echo "boutique : déjà démarrée"; exit 0; }
    setsid runuser -u appsvc -- python3 /opt/boutique/app.py >/dev/null 2>&1 </dev/null &
    sleep 1
    running && echo "boutique : démarrée" || { echo "boutique : échec, voir /var/log/boutique/app.log"; exit 1; } ;;
  stop) pkill -u appsvc -f /opt/boutique/app.py; echo "boutique : arrêtée" ;;
  restart) "$0" stop; sleep 1; "$0" start ;;
  status) running && echo "boutique : en marche" || { echo "boutique : arrêtée"; exit 3; } ;;
  *) echo "Usage : $0 {start|stop|restart|status}"; exit 2 ;;
esac
SH
chmod 755 /etc/init.d/boutique

cat > /srv/modeles/boutique.conf <<'CONF'
server {
    listen 80 default_server;
    access_log /var/log/nginx/boutique.access.log;
    error_log  /var/log/nginx/boutique.error.log;
    location / {
        proxy_pass http://127.0.0.1:9100;
    }
}
CONF
cat > /usr/local/sbin/synchro-web <<'SH'
#!/bin/bash
install -m 644 /srv/modeles/boutique.conf /etc/nginx/sites-available/default
nginx -s reload
echo "$(date '+%F %T') modèle boutique.conf appliqué" >> /var/log/synchro-web.log
SH
chmod 755 /usr/local/sbin/synchro-web
printf 'PATH=/usr/sbin:/usr/bin:/sbin:/bin\n* * * * * root /usr/local/sbin/synchro-web >/dev/null 2>&1\n' > /etc/cron.d/synchro-web
chmod 644 /etc/cron.d/synchro-web
