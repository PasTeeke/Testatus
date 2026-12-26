Alerte : le WAF signale une activité suspecte sur le serveur web.
Analyse le journal nginx (/var/log/nginx/access.log) pour identifier
l'IP qui scanne les endpoints sensibles, puis bloque-la avec iptables.
Le service nginx doit continuer à répondre normalement après le blocage.
