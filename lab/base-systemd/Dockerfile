# Image de base des scénarios SYSTEMD (systemd = PID 1). Expérimental : nécessite
# la HostConfig systemd (SYS_ADMIN + cgroup) appliquée par l'orchestrateur.
FROM ubuntu:24.04
ENV LANG=en_US.UTF-8 LC_ALL=en_US.UTF-8
RUN apt-get update && apt-get install -y --no-install-recommends locales \
 && sed -i "s/# en_US.UTF-8/en_US.UTF-8/" /etc/locale.gen \
 && locale-gen en_US.UTF-8 \
 && rm -rf /var/lib/apt/lists/*
ENV DEBIAN_FRONTEND=noninteractive container=docker

RUN apt-get update && apt-get install -y --no-install-recommends \
      systemd systemd-sysv \
      ca-certificates curl wget vim nano less procps psmisc lsof \
      iproute2 iputils-ping net-tools dnsutils netcat-openbsd \
      nginx cron file jq htop tree bash-completion sudo python3 asciinema tmux \
    && rm -rf /var/lib/apt/lists/*

# ttyd (binaire statique).
RUN set -e; ARCH="$(dpkg --print-architecture)"; case "$ARCH" in amd64) A=x86_64;; arm64) A=aarch64;; *) A=x86_64;; esac; \
    curl -fsSL "https://github.com/tsl0922/ttyd/releases/download/1.7.7/ttyd.${A}" -o /usr/local/bin/ttyd && chmod +x /usr/local/bin/ttyd

# Le site par défaut écoute aussi en IPv6 : nginx refuse alors de démarrer sur un hôte sans IPv6.
RUN sed -i '/listen \[::\]/d' /etc/nginx/sites-available/default

# Utilisateur candidat + sudo.
RUN useradd -m -s /bin/bash candidat && echo "candidat ALL=(ALL) NOPASSWD:ALL" > /etc/sudoers.d/candidat \
    && chmod 0440 /etc/sudoers.d/candidat

# Nettoyage des units inutiles en conteneur (accélère le boot systemd).
RUN find /etc/systemd/system /lib/systemd/system \
      \( -name '*.wants' -prune \) -o -name 'systemd-udev*' -print 2>/dev/null | true
RUN systemctl mask systemd-udevd.service systemd-udev-trigger.service \
      systemd-modules-load.service systemd-firstboot.service 2>/dev/null || true

# Service qui lance le terminal web (lit TTYD_BASE depuis l'environnement de PID 1).
COPY run-ttyd.sh /usr/local/bin/run-ttyd.sh
COPY ttyd.service /etc/systemd/system/ttyd.service
COPY testatus-break.service /etc/systemd/system/testatus-break.service
RUN chmod +x /usr/local/bin/run-ttyd.sh \
    && systemctl enable ttyd.service testatus-break.service

EXPOSE 7681
CMD ["/sbin/init"]
