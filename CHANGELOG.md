# Changements

## 2.4.0

- Première épreuve difficile, « La panne qui revient » : plusieurs causes s'enchaînent, et la réussite demande un site stable plus de deux minutes.
- README refait : visite guidée en images, schéma, cas d'usage, API, questions fréquentes et glossaire.

## 2.3.0

- Testatus a son propre dépôt, avec ses scripts : ils ne demandent plus le nom de l'application.
- `./install.sh --https` met en place le HTTPS avec un domaine, et `ADMIN_EMAIL` choisit l'identifiant du premier compte.
- Le README décrit l'installation, l'usage et chaque variable du `.env`.

## 2.2.0

- L'application web n'a plus accès au socket Docker. Un conteneur `filtre` le tient et refuse tout ordre non prévu.
- Dix échecs de connexion bloquent l'adresse IP 15 minutes.
- Politique de contenu (CSP) et HSTS.
- `backup.sh` chiffre les archives quand `BACKUP_KEY_FILE` est renseigné.

## 2.1.0

- Supprimer ou réinitialiser un compte coupe sa session tout de suite.
- Le terminal ne suit plus les redirections. Dans une épreuve `systemd`, le candidat pouvait s'en servir pour lire le réseau interne du serveur.

## 2.0.0

- Interface refaite, en clair, en sombre et sur mobile.
- Copier-coller, molette, seize épreuves vérifiées.
- Scripts `install.sh`, `backup.sh`, `restore.sh` et `update.sh`.
- Images en Node.js 24.
