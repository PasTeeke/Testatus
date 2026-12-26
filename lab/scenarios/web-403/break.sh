#!/bin/bash
mkdir -p /var/www/site
echo "<h1>Bienvenue</h1>" > /var/www/site/index.html
cat > /etc/nginx/sites-available/default <<'CONF'
server { listen 80 default_server; root /var/www/site; index index.html; }
CONF
# Contenu déployé par un compte applicatif (webdeploy), PAS root. Panne réaliste :
# permissions trop restrictives -> nginx (www-data) ne peut ni traverser le dossier
# ni lire le fichier. Bonne réponse : rendre le contenu lisible par le serveur web
# (dossier 755, fichier 644), sans jamais toucher au propriétaire root.
chown -R webdeploy:webdeploy /var/www/site
chmod 750 /var/www/site
chmod 640 /var/www/site/index.html
