# Image de base des épreuves Testatus : terminal web (ttyd) + outils de diagnostic.
FROM ubuntu:24.04
ENV LANG=en_US.UTF-8 LC_ALL=en_US.UTF-8
RUN apt-get update && apt-get install -y --no-install-recommends locales \
 && sed -i "s/# en_US.UTF-8/en_US.UTF-8/" /etc/locale.gen \
 && locale-gen en_US.UTF-8 \
 && rm -rf /var/lib/apt/lists/*

ENV DEBIAN_FRONTEND=noninteractive
RUN apt-get update && apt-get install -y --no-install-recommends \
      ca-certificates curl wget vim nano less procps psmisc lsof \
      iproute2 iputils-ping net-tools dnsutils netcat-openbsd \
      nginx cron file jq htop tree man-db bash-completion tmux \
      openssh-server \
      iptables openssl asciinema \
      python3 \
    && rm -rf /var/lib/apt/lists/*

# ttyd : terminal web (binaire statique officiel).
RUN set -e; ARCH="$(dpkg --print-architecture)"; \
    case "$ARCH" in amd64) A=x86_64;; arm64) A=aarch64;; *) A=x86_64;; esac; \
    curl -fsSL "https://github.com/tsl0922/ttyd/releases/download/1.7.7/ttyd.${A}" -o /usr/local/bin/ttyd \
    && chmod +x /usr/local/bin/ttyd && ttyd --version

# Le site par défaut écoute aussi en IPv6 : nginx refuse alors de démarrer sur un hôte sans IPv6.
RUN sed -i '/listen \[::\]/d' /etc/nginx/sites-available/default

# Un candidat non-root avec sudo (pour de vraies manips système sans risque hôte).
RUN useradd -m -s /bin/bash candidat \
    && apt-get update && apt-get install -y --no-install-recommends sudo && rm -rf /var/lib/apt/lists/* \
    && echo "candidat ALL=(ALL) NOPASSWD:ALL" > /etc/sudoers.d/candidat \
    && chmod 0440 /etc/sudoers.d/candidat

RUN mkdir -p /var/run/sshd

# Comptes applicatifs non privilégiés (bonnes pratiques : un service ne
# tourne jamais en root ; le contenu web appartient à un compte de déploiement).
RUN useradd -r -s /usr/sbin/nologin appsvc \
 && useradd -r -m -s /usr/sbin/nologin webdeploy

# Entrypoint générique : joue la panne (break.sh), démarre les services (start.sh),
# puis lance le terminal web branché sur bash.

# APT du candidat -> passe par le cache local du lab (pas d'Internet direct).
RUN echo 'Acquire::http::Proxy "http://testatus-aptcache:3142";' > /etc/apt/apt.conf.d/01proxy \
    && echo 'Acquire::https::Proxy "false";' >> /etc/apt/apt.conf.d/01proxy

COPY entrypoint.sh /usr/local/bin/entrypoint.sh
RUN chmod +x /usr/local/bin/entrypoint.sh
WORKDIR /home/candidat
EXPOSE 7681
ENTRYPOINT ["/usr/local/bin/entrypoint.sh"]
