#!/bin/bash
# L'export tourne en root : sans cela, lsof ne pourrait pas lire ses fichiers dans un conteneur.
setsid python3 /opt/boutique/export_commandes.py >/dev/null 2>&1 </dev/null &
for _ in $(seq 20); do [ "$(df --output=avail /var/spool/boutique | tail -1)" -eq 0 ] && break; sleep 0.5; done
service boutique start
install -m 644 /srv/modeles/boutique.conf /etc/nginx/sites-available/default
nginx
service cron start
rm -rf /lab # sinon le candidat y lit la panne
