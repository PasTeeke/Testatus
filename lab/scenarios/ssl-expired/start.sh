#!/bin/bash
# Nginx échoue au démarrage (certificat invalide) — c'est la panne.
nginx -g 'daemon on;' 2>/tmp/nginx-ssl-error.log || true
