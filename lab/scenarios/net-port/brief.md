Une API de santé doit répondre sur http://localhost:8080/ et renvoyer "healthy".
Un client de test (commande: curl -s localhost:8080) échoue.
Le service tourne pourtant. Diagnostique pourquoi le port 8080 ne répond pas
et rends l'API joignable sur 8080.
