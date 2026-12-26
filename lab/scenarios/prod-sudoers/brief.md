Incident : plus personne ne peut utiliser sudo (erreur de syntaxe dans /etc/sudoers).
Tu es connecté en root pour l'intervention. Répare la configuration sudo
proprement (utilise visudo) pour que l'utilisateur 'candidat' puisse à nouveau
faire "sudo -l" sans erreur.
