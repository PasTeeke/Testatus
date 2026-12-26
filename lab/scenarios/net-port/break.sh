#!/bin/bash
# Un petit serveur de santé écoute sur le MAUVAIS port (9090 au lieu de 8080).
# Le service tourne, mais les clients qui tentent 8080 n'obtiennent rien.
cat > /opt/health.py <<'PY'
import http.server, socketserver
class H(http.server.BaseHTTPRequestHandler):
    def do_GET(self):
        self.send_response(200); self.end_headers(); self.wfile.write(b"healthy\n")
    def log_message(self, *a): pass
socketserver.TCPServer(("0.0.0.0", 9090), H).serve_forever()
PY
