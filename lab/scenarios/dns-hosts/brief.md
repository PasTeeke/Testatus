Un script de test fait: curl http://api.interne.lab/  et doit recevoir "pong".
Le service tourne en local et écoute sur le port 80, mais le nom api.interne.lab
ne résout pas correctement. Corrige la résolution de noms pour que la commande
curl http://api.interne.lab/ fonctionne.
