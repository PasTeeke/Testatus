#!/bin/bash
# Un processus mal configuré a rempli le disque avec un fichier de log géant.
# Le vrai disque du conteneur a un quota (tmpfs /tmp limité par docker.js),
# donc on simule un disque "plein" sur /var/log avec un gros fichier fictif
# et en cassant les permissions du répertoire de log de l'app.
mkdir -p /var/log/monapp /opt/monapp
# Fichier de log géant (debug verbeux non désactivé = mauvaise pratique n°1)
dd if=/dev/zero of=/var/log/monapp/debug.log bs=1M count=200 2>/dev/null
chmod 000 /var/log/monapp     # l'app ne peut plus écrire (mauvaise pratique n°2 : root a fait chmod 000)
cat > /opt/monapp/app.py << 'PY'
import http.server, socketserver, logging, os, sys
log_dir = "/var/log/monapp"
try:
    logging.basicConfig(filename=f"{log_dir}/app.log", level=logging.INFO)
    logging.info("service démarré")
except Exception as e:
    print(f"ERREUR: impossible d'écrire dans {log_dir}: {e}", file=sys.stderr)
    sys.exit(1)
class H(http.server.BaseHTTPRequestHandler):
    def do_GET(self): self.send_response(200); self.end_headers(); self.wfile.write(b"ok\n")
    def log_message(self, *a): pass
socketserver.TCPServer(("0.0.0.0", 8080), H).serve_forever()
PY
