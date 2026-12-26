Le service "siteweb.service" doit tourner et servir http://localhost/ (port 80).
Il est en échec (systemctl status siteweb -> failed). Utilise systemctl et
journalctl -u siteweb pour comprendre, corrige l'unité et rends le service actif
(HTTP 200 sur http://localhost/).
