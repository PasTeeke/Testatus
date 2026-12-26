#!/bin/bash
mkdir -p /opt/monapp
cat > /opt/monapp/app.py <<'PY'
import json, http.server, socketserver
CONF="/etc/monapp/config.json"
class H(http.server.BaseHTTPRequestHandler):
    def do_GET(self):
        try:
            with open(CONF) as f: cfg=json.load(f)
            body=json.dumps({"status":"ok","service":cfg["service_name"]}).encode()
            self.send_response(200); self.send_header("Content-Type","application/json"); self.end_headers(); self.wfile.write(body)
        except Exception as e:
            self.send_response(500); self.end_headers(); self.wfile.write(("erreur: %s\n"%e).encode())
    def log_message(self,*a): pass
socketserver.TCPServer(("0.0.0.0",8080),H).serve_forever()
PY
# Panne : le fichier de config n'existe pas -> 500. (Le candidat doit le créer,
# valide JSON, avec la clé service_name.)
rm -rf /etc/monapp
