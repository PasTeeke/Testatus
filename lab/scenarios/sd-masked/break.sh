#!/bin/bash
mkdir -p /var/www/html; echo "<h1>OK</h1>" > /var/www/html/index.html
systemctl stop nginx 2>/dev/null || true
systemctl mask nginx 2>/dev/null || true   # PANNE : service masqué
