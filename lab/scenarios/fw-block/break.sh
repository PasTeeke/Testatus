#!/bin/bash
cat > /opt/api.py <<'PY'
import http.server, socketserver
class H(http.server.BaseHTTPRequestHandler):
    def do_GET(self): self.send_response(200); self.end_headers(); self.wfile.write(b"healthy\n")
    def log_message(self,*a): pass
socketserver.TCPServer(("0.0.0.0",8080),H).serve_forever()
PY
# Panne : règle iptables qui DROP le port 8080.
iptables -A INPUT -p tcp --dport 8080 -j DROP 2>/dev/null || true
