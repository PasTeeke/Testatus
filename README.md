# Testatus

Testatus fait passer des épreuves Linux. L'examinateur choisit une panne et envoie un lien. Le candidat l'ouvre dans son navigateur, obtient un vrai terminal sur un serveur en panne, et le répare. La session est enregistrée et se relit ensuite.

![Espace examinateur : création d'une épreuve, sessions et enregistrements](docs/images/testatus-tableau.jpg)

## Sommaire

- [Épreuves fournies](#épreuves-fournies)
- [Cas d'usage](#cas-dusage)
- [Comment ça marche](#comment-ça-marche)
- [Installer](#installer)
- [Faire passer une épreuve](#faire-passer-une-épreuve)
- [Visite guidée](#visite-guidée)
- [Ouvrir l'accès](#ouvrir-laccès)
- [Configurer](#configurer)
- [Comptes](#comptes)
- [Ajouter une épreuve](#ajouter-une-épreuve)
- [Sauvegarder et restaurer](#sauvegarder-et-restaurer)
- [Mettre à jour](#mettre-à-jour)
- [Arrêter ou désinstaller](#arrêter-ou-désinstaller)
- [API](#api)
- [Dépannage](#dépannage)
- [Questions fréquentes](#questions-fréquentes)
- [Sécurité](#sécurité)
- [Commandes utiles](#commandes-utiles)
- [Contenu du dépôt](#contenu-du-dépôt)
- [Glossaire](#glossaire)
- [Travailler sur le code](#travailler-sur-le-code)
- [Licence](#licence)

## Épreuves fournies

| Thème | Épreuve | Niveau |
|---|---|---|
| Web | Nginx renvoie 502 | facile |
| Web | Nginx renvoie 403 | facile |
| Web | Application en erreur 500 | moyen |
| Système | Cron silencieux | moyen |
| Système | Processus qui sature le processeur | moyen |
| Réseau | Port injoignable | moyen |
| Réseau | Résolution de noms cassée | facile |
| Réseau | Pare-feu qui bloque un port | moyen |
| systemd | Unité défaillante | moyen |
| systemd | Service masqué | facile |
| Incident | Suppression accidentelle | moyen |
| Incident | sudoers cassé | moyen |
| Incident | Disque saturé | moyen |
| Incident | La panne qui revient | difficile |
| Sécurité | SSH refuse les connexions | moyen |
| Sécurité | Détection d'intrusion dans les journaux | moyen |
| Sécurité | Certificat invalide | moyen |

Chaque épreuve se corrige seule : une commande vérifie que la panne est réparée. Les deux épreuves systemd sont coupées au départ (voir [Sécurité](#sécurité)).

### Sujets donnés aux candidats

| Identifiant | Sujet |
|---|---|
| `web-502` | Le site sur http://localhost/ est inaccessible. Rétablis un code HTTP 200. |
| `web-403` | Le site sur http://localhost/ répond 403. Le contenu est présent sur le serveur. Rétablis un accès normal (HTTP 200). |
| `app-500` | L'application sur http://localhost:8080/ retourne une erreur 500. Rends-la fonctionnelle (HTTP 200). |
| `linux-cron` | Un job automatique est censé s'exécuter chaque minute, mais il ne produit aucun résultat. Trouve pourquoi et fais en sorte qu'il fonctionne correctement. |
| `proc-hog` | Le serveur est très lent et les ressources semblent épuisées. Identifie la cause et rétablis des performances normales durablement. |
| `net-port` | Une API est supposée répondre sur http://localhost:8080/ mais la requête échoue. Rends le service joignable. |
| `dns-hosts` | curl http://api.interne.lab/ doit renvoyer 'pong' mais la requête échoue. Rétablis la communication. |
| `fw-block` | Le service sur le port 8080 tourne, mais il est injoignable depuis le réseau. Rétablis l'accès. |
| `sd-unit` | Le service siteweb ne fonctionne pas. Le site sur http://localhost/ doit être accessible (HTTP 200). |
| `sd-masked` | nginx ne démarre pas et toutes les tentatives de démarrage échouent. Rétablis le service web (HTTP 200 sur http://localhost/). |
| `prod-rm` | Le site web est tombé après une opération de maintenance. Rétablis un service web fonctionnel (HTTP 200). |
| `prod-sudoers` | Plus aucun utilisateur ne peut exécuter de commandes avec les droits élevés. Tu interviens en root. Rétablis le fonctionnement normal. |
| `ssh-config` | L'équipe ne peut plus accéder au serveur à distance. Le service est démarré. Rétablis un accès fonctionnel pour l'utilisateur 'candidat'. |
| `log-intrusion` | Le système de surveillance remonte une activité anormale sur le serveur web. Analyse les journaux, identifie la source et prends les mesures nécessaires pour la bloquer. Le site doit rester accessible. |
| `disk-full` | L'application refuse de démarrer et ne répond pas sur http://localhost:8080/. Diagnostique, résous le problème et rends le service disponible. |
| `cascade` | La boutique sur http://localhost/ répond en erreur. Un collègue l'a réparée deux fois ce matin, mais elle retombe. Rétablis-la durablement et explique la cause dans ton compte-rendu. L'application se pilote avec « service boutique ». La réussite s'affiche quand le site tient plus de deux minutes d'affilée. |
| `ssl-expired` | Le site HTTPS est inaccessible. Aucune requête n'aboutit sur https://localhost/. Rétablis le service. |

## Cas d'usage

**Recruter un administrateur système.** Envoyez deux liens : une épreuve facile pour la prise en main, puis une moyenne. Pour un profil confirmé, prévoyez 45 minutes sur « La panne qui revient » : plusieurs causes s'y enchaînent. Relisez la session avant l'entretien et partez de ce que la personne a fait.

**Former une équipe.** Donnez la même panne à tous, puis comparez les démarches à partir des enregistrements.

**S'entraîner seul.** Créez une épreuve et jouez-la. Vous pouvez la remettre à zéro autant de fois que nécessaire.

**Travaux pratiques.** Un lien par élève, sans installation sur leurs machines. Comptez 512 Mo de mémoire par élève.

## Comment ça marche

```mermaid
flowchart LR
  E[Examinateur] --> T[testatus<br>interface, API, enregistrement]
  C[Candidat] -->|lien, terminal web| T
  T --> F[testatus-filtre]
  F --> D[Docker]
  D --> X[Conteneur de l'épreuve]
  X --> K[testatus-aptcache]
```

1. La création d'un lien réserve une session. Avec le démarrage différé, le conteneur naît à la première ouverture.
2. Le conteneur démarre, et son script `break.sh` installe la panne.
3. Le terminal du navigateur est relié au conteneur, et tout ce qui s'affiche est enregistré.
4. Une commande de contrôle vérifie la réparation.
5. À la fin du temps, le conteneur est supprimé. L'enregistrement reste.

| Conteneur | Rôle | Port | Données |
|---|---|---|---|
| `testatus` | Interface, API, enregistrements | 5000, sur la machine seulement | Volumes `testatus_rec` et `testatus_data` |
| `testatus-filtre` | Seul à parler à Docker | aucun | aucune |
| `testatus-aptcache` | Cache des paquets pour `apt install` | aucun | Volume `testatus_aptcache` |
| Un par session | Le serveur en panne | aucun | Effacé à la fin |

Les limites d'un conteneur se règlent dans `.env` : voir [Configurer](#configurer).

## Installer

Il faut une machine Linux ou macOS avec Docker, son plugin `docker compose`, `git` et `openssl`. Sous Linux, si Docker manque : `curl -fsSL https://get.docker.com | sudo sh`. **Prenez une machine dédiée, sans autre service** (voir [Sécurité](#sécurité)). Prévoyez 6 Go de disque, et 512 Mo de mémoire par candidat présent en même temps. La première installation est longue : elle construit seize épreuves.

### Avec le script

```bash
git clone https://github.com/PasTeeke/Testatus.git
cd Testatus
ADMIN_EMAIL=vous@exemple.fr ./install.sh
```

Remplacez l'adresse par la vôtre : elle sert d'identifiant. Le script :

1. crée `.env` à partir de `.env.example` et y écrit des secrets tirés au hasard ;
2. construit les images et démarre les conteneurs ;
3. attend que l'application réponde ;
4. affiche l'adresse, l'identifiant et le mot de passe.

L'interface est alors sur `http://localhost:5000`. Le mot de passe reste lisible dans `.env`, à la ligne `SEED_ADMIN_PASSWORD`. Relancer le script ne change pas un `.env` déjà présent.

### À la main

```bash
cp .env.example .env
chmod 600 .env
```

Remplissez dans `.env` :

- `JWT_SECRET` : le résultat de `openssl rand -hex 32` ;
- `SEED_ADMIN_EMAIL` et `SEED_ADMIN_PASSWORD` : votre premier compte ;
- `PUBLIC_URL` : l'adresse que verront les candidats.

Puis démarrez :

```bash
./lab/build-images.sh
docker compose up -d --build
```

## Faire passer une épreuve

1. Choisissez une épreuve et une durée (une heure au plus). Le champ « Candidat » est un repère pour vous.
2. Cliquez sur « Générer le lien » et envoyez-le. Avec le démarrage différé, le chrono part à la première ouverture.
3. Le candidat répare la panne et remplit un court compte-rendu. S'il casse tout, il peut remettre l'épreuve à zéro : le lien et l'heure de fin ne changent pas.
4. Relisez la session dans « Enregistrements ». Les pauses de plus de deux secondes sont raccourcies.

Dans le terminal, Ctrl+V, Ctrl+Maj+V ou Maj+Inser collent. Sélectionner du texte le copie, et la molette remonte l'historique. Un rappel est affiché sous le sujet.

Un enregistrement se télécharge au format asciinema (`.cast`) ou en page HTML lisible sans réseau. Il est supprimé après deux semaines. Prévenez les candidats que la session est enregistrée.

Essayez une épreuve vous-même avant le premier vrai examen, depuis le réseau d'un candidat.

### Lire une session

Le résultat dit si la panne est réparée. L'enregistrement dit comment :

- la personne lit-elle les journaux avant de modifier ?
- vérifie-t-elle son hypothèse, ou essaie-t-elle au hasard ?
- contrôle-t-elle le résultat après la correction ?
- le compte-rendu décrit-il la cause, ou seulement la commande tapée ?

Un échec avec une bonne démarche vaut souvent mieux qu'une réussite par chance. Donnez la même épreuve et la même durée à tous les candidats d'un poste.

## Visite guidée

Les captures montrent des données fictives.

### Espace examinateur

![Espace examinateur : création d'épreuve et sessions](docs/images/testatus-tableau.jpg)

Tout tient sur une page : créer une épreuve, suivre les sessions en cours, relire les enregistrements.

### Ce que voit le candidat

![Page du candidat : sujet, chrono et terminal](docs/images/testatus-candidat.jpg)

Le sujet, le temps restant et un vrai terminal. Le candidat n'installe rien.

### Compte-rendu

![Compte-rendu demandé au candidat](docs/images/testatus-compte-rendu.jpg)

À la fin, le candidat explique ce qu'il a trouvé et corrigé. Une réparation sans explication se voit tout de suite.

### Enregistrements

![Liste des sessions enregistrées](docs/images/testatus-enregistrements.jpg)

Chaque session reste deux semaines, avec son résultat et le compte-rendu.

### Relecture

![Relecture d'une session dans le terminal](docs/images/testatus-relecture.jpg)

La session se rejoue comme une vidéo, en texte. Le format `.cast` se lit aussi avec asciinema.

### Statistiques

![Réussite et temps par épreuve](docs/images/testatus-statistiques.jpg)

Le taux de réussite et la durée par épreuve aident à choisir la suivante.

### Mode sombre

![L'espace examinateur en mode sombre](docs/images/testatus-sombre.jpg)

Le bouton en bas du menu change de thème. Le choix est gardé dans le navigateur.

## Ouvrir l'accès

Après l'installation, Testatus ne répond que sur la machine elle-même. Trois façons de l'ouvrir :

### Tunnel SSH

Rien à changer sur le serveur. Depuis votre poste :

```bash
ssh -L 5000:127.0.0.1:5000 vous@serveur
```

Ouvrez ensuite `http://localhost:5000`.

### Réseau privé

Mettez l'adresse privée du serveur dans `BIND_IP` (fichier `.env`), puis lancez `docker compose up -d`. Le trafic passe en clair : gardez ce mode pour un réseau de confiance.

### Domaine en HTTPS

Faites pointer le domaine vers le serveur, ouvrez les ports 80 et 443, puis :

```bash
DOMAIN=testatus.exemple.fr ./install.sh --https
```

Caddy demande le certificat à Let's Encrypt et le renouvelle. Le port 5000 n'est plus publié. La commande marche aussi sur une installation locale déjà en place : les données restent. Elle enregistre le domaine dans `.env`, sous le nom `DOMAIN`.

Avec ce mode, toute commande Compose lancée à la main prend les deux fichiers :

```bash
docker compose -f docker-compose.yml -f docker-compose.https.yml up -d
```

### Derrière un proxy que vous avez déjà

Proxy installé sur le serveur (nginx, HAProxy, Caddy) : gardez l'installation locale, envoyez le domaine vers `127.0.0.1:5000` et mettez `TRUST_PROXY=true` dans `.env`.

Proxy en conteneur : lancez `./install.sh --proxy`. Testatus rejoint le réseau Docker `edge` sans publier de port. Raccordez votre proxy à ce réseau et envoyez le domaine vers `testatus:5000`. Avec Caddy :

```
testatus.exemple.fr {
    reverse_proxy testatus:5000
}
```

Les liens envoyés aux candidats commencent par `PUBLIC_URL`. `./install.sh --https` la remplit. Dans les autres modes, mettez-y l'adresse vue par les candidats, puis `docker compose up -d`.

## Configurer

Tous les réglages de démarrage sont dans `.env`. Après un changement, lancez `docker compose up -d`. Ne publiez jamais ce fichier : il contient vos secrets, et `.gitignore` l'exclut de git. « Créé » veut dire qu'`install.sh` tire la valeur au hasard.

### À remplir

| Variable | Valeur de départ | Rôle |
|---|---|---|
| `JWT_SECRET` | créé | Signe les connexions. 32 caractères au moins. Le changer déconnecte tout le monde |
| `SEED_ADMIN_EMAIL` | `examinateur@testatus.local` | Identifiant du premier administrateur |
| `SEED_ADMIN_PASSWORD` | créé | Son mot de passe. Pour le changer, modifiez cette ligne |
| `ORG_NAME` | `Testatus` | Nom affiché |

### Réseau

| Variable | Valeur de départ | Rôle |
|---|---|---|
| `BIND_IP` | `127.0.0.1` | Adresse d'écoute. IP du réseau local, ou `0.0.0.0` pour toutes |
| `TRUST_PROXY` | `false` | `true` si un proxy est placé devant. Laissez `false` sinon : un client pourrait mentir sur son adresse IP |
| `DOMAIN` | vide | Domaine servi en HTTPS. Rempli par `./install.sh --https` |
| `PUBLIC_URL` | `http://localhost:5000` | Début des liens des candidats, par exemple `https://testatus.exemple.fr` |

### Limites de chaque candidat

| Variable | Valeur de départ | Rôle |
|---|---|---|
| `SESSION_TTL_MIN` | `60` | Durée proposée, en minutes. 60 au plus |
| `LAB_MEMORY_MB` | `512` | Mémoire |
| `LAB_CPUS` | `1` | Processeurs |
| `LAB_PIDS` | `200` | Nombre de processus |
| `LAB_DISK_MB` | `2048` | Disque. Au-delà, l'épreuve est détruite |
| `LAB_TMP_MB` | `256` | Taille de `/tmp` |
| `LAB_ALLOW_SYSTEMD` | `false` | Permet les deux épreuves systemd |
| `USER_MAX_LINKS` | `3` | Liens actifs par examinateur |

Le serveur SMTP se règle à l'écran, dans « Réglages e-mail ».

## Comptes

| Rôle | Peut |
|---|---|
| Administrateur (compte du `.env`) | Tout : comptes, statistiques, état du système, e-mail |
| Examinateur | Créer des épreuves, voir ses sessions et ses enregistrements |

L'administrateur crée les examinateurs par adresse e-mail. Chacun reçoit un lien d'activation, valable 48 heures et une seule fois, pour choisir son mot de passe. Sans SMTP, le lien s'affiche à l'écran. Un candidat n'a pas de compte : son lien suffit.

Cinq échecs de connexion bloquent le compte 15 minutes, et dix échecs bloquent l'adresse IP pour la même durée.

## Ajouter une épreuve

1. Créez `lab/scenarios/<id>/` avec un `Dockerfile` (`FROM testatus-base`), un `break.sh` (la panne, lancé en root au démarrage) et un `start.sh` (les services). Partez d'une copie de `lab/scenarios/web-502`.
2. Ajoutez une entrée dans `lab/scenarios.json` : `id`, `name`, `category`, `difficulty`, `image` (`testatus-<id>:latest`), `brief` (le sujet montré au candidat) et `check` (la commande qui réussit quand la panne est réparée). `asRoot: true` ouvre le terminal en root, utile quand la panne bloque `sudo`. `tmpfs` ajoute un petit disque, par exemple `{"/var/spool/app": "rw,size=64m"}` : il compte dans `LAB_MEMORY_MB`.
3. Lancez `./lab/build-images.sh`, puis `docker compose restart backend`.

Enregistrez vos fichiers avec `git commit` : `update.sh` refuse de tourner sur un dépôt modifié. Une épreuve sur Docker lui-même n'est pas possible : donner Docker au candidat lui donnerait le serveur.

## Sauvegarder et restaurer

```bash
./backup.sh                    # dans backups/
./backup.sh /mnt/sauvegardes   # dans un autre dossier
```

L'archive contient les comptes, les réglages, les enregistrements et le fichier `.env`. Testatus continue de tourner. Les 14 dernières archives sont gardées, ou un autre nombre avec `KEEP=30 ./backup.sh`. Les terminaux ouverts n'y sont pas.

Pour une sauvegarde chaque nuit à 2 h 17, ajoutez cette ligne avec `crontab -e`, en adaptant les chemins. Choisissez si possible un autre disque :

```
17 2 * * * /chemin/vers/Testatus/backup.sh /mnt/sauvegardes
```

### Chiffrer les archives

Une archive contient des mots de passe. Pour la chiffrer, créez une fois un fichier de clé :

```bash
(umask 077; openssl rand -hex 32 > ~/.testatus-backup.key)
```

Donnez ensuite son chemin à `backup.sh`, `restore.sh` et `update.sh`, y compris dans la ligne `crontab` :

```bash
BACKUP_KEY_FILE=~/.testatus-backup.key ./backup.sh
```

Gardez une copie de la clé hors du serveur. Sans elle, l'archive est perdue.

### Restaurer

```bash
./restore.sh backups/testatus-2027-01-31_021700.tar.gz
```

Le script sauvegarde les données actuelles, puis les remplace. Sur une machine neuve, clonez le dépôt et lancez la même commande : elle installe d'abord Testatus avec le `.env` de l'archive. Si l'ancienne installation était en HTTPS, lancez ensuite `./install.sh --https`.

## Mettre à jour

```bash
./update.sh
```

Le script sauvegarde, récupère la nouvelle version, reconstruit et vérifie que Testatus répond. Sinon, il remet l'ancienne version avec ses données. Il signale aussi les réglages ajoutés à `.env.example`. Testatus s'arrête quelques secondes au redémarrage. Attendez la fin des épreuves en cours.

Les changements de chaque version sont dans [CHANGELOG.md](CHANGELOG.md).

## Arrêter ou désinstaller

```bash
docker compose stop       # arrêter, tout garder
docker compose start      # relancer
docker compose down       # supprimer les conteneurs, garder les données
docker compose down -v    # tout supprimer, données comprises
```

La dernière commande est définitive.

## API

L'interface passe par une API JSON que vous pouvez appeler. Les exemples utilisent `curl` et `jq`.

```bash
JETON=$(curl -s http://localhost:5000/api/login -H 'Content-Type: application/json' \
  -d '{"email":"vous@exemple.fr","password":"votre mot de passe"}' | jq -r .token)

curl -s http://localhost:5000/api/scenarios -H "Authorization: Bearer $JETON"
```

| Requête | Effet |
|---|---|
| `GET /api/scenarios` | Épreuves disponibles |
| `GET /api/sessions`, `POST /api/sessions` | Sessions en cours, création d'un lien |
| `DELETE /api/sessions/:token` | Arrête une session |
| `GET /api/recordings` | Enregistrements |
| `GET /api/recordings/:id/download` | Fichier `.cast` |
| `GET /api/stats` | Statistiques, administrateur seulement |
| `GET /api/health` | État du serveur, sans jeton |

## Dépannage

Commencez par le journal :

```bash
docker compose ps
docker compose logs --tail 50 backend
```

| Problème | Cause probable | Que faire |
|---|---|---|
| `JWT_SECRET` refusé au démarrage | Valeur vide, trop courte ou recopiée du modèle | Mettez le résultat de `openssl rand -hex 32` dans `.env`, puis `docker compose up -d` |
| Page inaccessible depuis un autre poste | L'application n'écoute que sur la machine | Voir [Ouvrir l'accès](#ouvrir-laccès) |
| « port is already allocated » | Un autre programme utilise le port 5000 | Arrêtez-le, ou changez le premier `5000` de la ligne `ports` dans `docker-compose.yml` |
| Certificat HTTPS refusé par le navigateur | Le domaine ne pointe pas vers le serveur, ou le port 80 est fermé | Corrigez, puis lisez `docker compose -f docker-compose.yml -f docker-compose.https.yml logs caddy` |
| Un changement dans `.env` ne fait rien | Le conteneur garde les anciennes valeurs | `docker compose up -d` (pas `restart`) |
| Les liens commencent par `http://localhost` | `PUBLIC_URL` n'est pas réglée | Mettez l'adresse publique dans `.env` |
| « image introuvable » à la création | Les épreuves ne sont pas construites | `./lab/build-images.sh` |
| Le terminal reste noir derrière un proxy | Le proxy bloque les WebSockets | Laissez passer les en-têtes `Upgrade` et `Connection` |
| Une épreuve systemd ne démarre pas | Coupée au départ, ou hôte en cgroup v2 | `LAB_ALLOW_SYSTEMD=true`, puis essayez avant l'examen |
| Mot de passe administrateur oublié |  | Changez `SEED_ADMIN_PASSWORD` dans `.env`, puis `docker compose up -d` |

## Questions fréquentes

**Le candidat doit-il installer quelque chose ?**
Non. Un navigateur récent suffit. Un ordinateur est bien plus pratique qu'un téléphone.

**Peut-il chercher sur Internet ?**
Dans un autre onglet, oui : Testatus ne surveille que le terminal. Son conteneur, lui, n'a pas accès à Internet.

**Que se passe-t-il s'il ferme l'onglet ?**
Le conteneur continue jusqu'à la fin du temps. En rouvrant le même lien, il retrouve le serveur comme il l'a laissé.

**Peut-on avoir plusieurs pannes dans un examen ?**
Pas dans une seule session. Envoyez un lien par épreuve.

**Combien de candidats en même temps ?**
Cela dépend de la mémoire. Chaque compte a aussi une limite de liens actifs, `USER_MAX_LINKS`.

**Pourquoi une machine dédiée ?**
Le candidat est root dans un conteneur qui partage le noyau du serveur. Une machine à part limite les dégâts en cas de faille.

## Sécurité

Le candidat est root dans son conteneur. Ce qui le retient :

- un conteneur par session, supprimé à l'échéance, avec mémoire, processeur, processus et disque limités ;
- un réseau Docker sans accès à Internet, où `apt install` passe par un cache prévu pour ça ;
- un jeton imprévisible dans l'adresse ;
- un second conteneur, `testatus-filtre`, seul à parler à Docker. Il n'accepte que la gestion des conteneurs d'épreuve, sans dossier du serveur ni mode privilégié.

Ce qui reste possible :

- Les conteneurs partagent le noyau du serveur. Une faille du noyau ou de Docker permettrait d'en sortir. D'où la machine dédiée.
- Les candidats présents en même temps sont sur le même réseau interne et peuvent tenter de se joindre.
- Avec `LAB_ALLOW_SYSTEMD=true`, les épreuves systemd reçoivent la capacité `SYS_ADMIN`, qui affaiblit la barrière. Gardez-les pour des candidats de confiance. Elles ont été vérifiées sur un hôte en cgroup v1, pas en cgroup v2, celui des Linux récents.

Testatus n'a pas reçu d'audit de sécurité externe. Seules les pages des candidats ont besoin d'être publiques.

## Commandes utiles

À lancer depuis le dossier du dépôt.

| Commande | Effet |
|---|---|
| `./install.sh` | Crée `.env`, construit les images, démarre et affiche les identifiants |
| `DOMAIN=testatus.exemple.fr ./install.sh --https` | Pareil, avec un certificat Let's Encrypt |
| `./install.sh --proxy` | Pareil, derrière un proxy en conteneur |
| `./backup.sh [dossier]` | Fait une archive de la base, des fichiers et du `.env` |
| `./restore.sh <archive>` | Remet une archive, après avoir sauvegardé l'état actuel |
| `./update.sh` | Sauvegarde, installe la nouvelle version, et revient en arrière si elle ne répond pas |
| `./lab/build-images.sh` | Construit les images des épreuves |
| `docker compose ps` | État des conteneurs |
| `docker compose logs -f backend` | Journal en direct, Ctrl+C pour sortir |
| `docker compose restart backend` | Redémarre sans relire `.env` |
| `docker compose up -d` | Applique un changement du `.env` |
| `curl http://localhost:5000/api/health` | Répond quand l'application tourne |

## Contenu du dépôt

| Chemin | Rôle |
|---|---|
| `backend/src/` | Code du serveur |
| `backend/public/` | Interface web, polices et bibliothèques, servies sans CDN |
| `lab/scenarios.json` | Liste des épreuves, sujets et contrôles |
| `lab/scenarios/` | Un dossier par épreuve |
| `lab/base/` | Image commune aux épreuves |
| `docker-compose.yml` | Installation de base |
| `docker-compose.https.yml`, `Caddyfile` | HTTPS automatique avec Caddy |
| `docker-compose.together.yml` | Installation derrière un proxy en conteneur |
| `.env.example` | Modèle de configuration, à copier en `.env` |
| `tests/run.sh` | Vérifications lancées aussi par GitHub |
| `CHANGELOG.md` | Ce qui change à chaque version |

## Glossaire

| Mot | Sens |
|---|---|
| asciinema | Format d'enregistrement d'un terminal, en texte |
| cgroup | Mécanisme Linux qui limite mémoire et processeur |
| Conteneur | Petit serveur isolé, créé pour une session |
| Démarrage différé | Le chrono part à la première ouverture du lien |
| Jeton | Partie secrète du lien du candidat |
| Scénario | Une épreuve : sa panne, son sujet et son contrôle |

## Travailler sur le code

Le back-end Node.js (Express) sert l'API et une page HTML sans étape de build. `backend/src/filtre.js` contient la liste des ordres Docker permis.

```bash
npm --prefix backend ci
tests/run.sh
```

`tests/run.sh` vérifie les pages, le refus des secrets d'exemple, le filtre Docker, les comptes, la lecture des enregistrements, les scripts et les fichiers Compose. Il n'a besoin ni de base ni de conteneur. Sur GitHub, chaque proposition lance ces tests, cherche les failles connues dans les dépendances et construit l'image. Dependabot propose les mises à jour chaque semaine.

Pour publier une version : complétez `CHANGELOG.md`, puis `git tag v2.4.0` et `git push --tags`.

## Licence

[MIT](LICENSE). Le dépôt contient aussi les polices Atkinson Hyperlegible Next et Mono, Cytoscape.js, asciinema-player et les icônes Lucide, avec leur licence dans `backend/public/suite/`.
