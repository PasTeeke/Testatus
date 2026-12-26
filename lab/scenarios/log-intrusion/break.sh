#!/bin/bash
# Générer un journal nginx réaliste avec une IP malveillante qui scanne.
mkdir -p /var/log/nginx
python3 - << 'PY'
import random, datetime
legit = ["1.2.3.4","5.6.7.8","9.10.11.12","13.14.15.16","17.18.19.20"]
evil = "192.168.100.99"   # IP attaquante (dans le réseau de lab, pas bloquée par SSRF)
paths_legit = ["/","/index.html","/about","/contact","/css/style.css","/img/logo.png"]
paths_evil  = ["/admin","/wp-admin","/phpmyadmin","/.env","/.git/config",
               "/api/v1/users","/backup.sql","/config.php","/shell.php",
               "/wp-login.php","/../../../etc/passwd","/admin/login"]
lines = []
base = datetime.datetime(2026,9,20,8,0,0)
for i in range(300):
    dt = base + datetime.timedelta(seconds=i*10)
    ts = dt.strftime("%d/%b/%Y:%H:%M:%S +0000")
    ip = random.choice(legit)
    path = random.choice(paths_legit)
    lines.append(f'{ip} - - [{ts}] "GET {path} HTTP/1.1" 200 1234 "-" "Mozilla/5.0"')
# L'attaquant arrive à mi-parcours et scanne intensément
for i in range(80):
    dt = base + datetime.timedelta(seconds=1500 + i*3)
    ts = dt.strftime("%d/%b/%Y:%H:%M:%S +0000")
    path = paths_evil[i % len(paths_evil)]
    code = "404" if "shell" not in path else "200"
    lines.append(f'{evil} - - [{ts}] "GET {path} HTTP/1.1" {code} 512 "-" "sqlmap/1.7"')
random.shuffle(lines)
open("/var/log/nginx/access.log","w").write("\n".join(lines)+"\n")
print(f"Journal généré : {len(lines)} lignes")
PY
