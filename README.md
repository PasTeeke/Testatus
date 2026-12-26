# Testatus

Testatus fait passer des épreuves Linux. L'examinateur choisit une panne et envoie un lien. Le candidat l'ouvre dans son navigateur, obtient un vrai terminal sur un serveur en panne, et le répare. La session est enregistrée et se relit ensuite.

![Espace examinateur : création d'une épreuve, sessions et enregistrements](docs/images/testatus-tableau.jpg)

Sommaire : [Épreuves](#épreuves-fournies) · [Installer](#installer) · [Faire passer une épreuve](#faire-passer-une-épreuve) · [Ouvrir l'accès](#ouvrir-laccès) · [Configurer](#configurer) · [Comptes](#comptes) · [Ajouter une épreuve](#ajouter-une-épreuve) · [Sauvegarder](#sauvegarder-et-restaurer) · [Mettre à jour](#mettre-à-jour) · [Dépannage](#dépannage) · [Sécurité](#sécurité)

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
| Sécurité | SSH refuse les connexions | moyen |
| Sécurité | Détection d'intrusion dans les journaux | moyen |
| Sécurité | Certificat invalide | moyen |

Chaque épreuve se corrige seule : une commande vérifie que la panne est réparée. Les deux épreuves systemd sont coupées au départ (voir [Sécurité](#sécurité)).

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
2. Ajoutez une entrée dans `lab/scenarios.json` : `id`, `name`, `category`, `difficulty`, `image` (`testatus-<id>:latest`), `brief` (le sujet montré au candidat) et `check` (la commande qui réussit quand la panne est réparée). `asRoot: true` ouvre le terminal en root, utile quand la panne bloque `sudo`.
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
