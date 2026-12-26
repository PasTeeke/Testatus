# Cache/proxy APT partagé du lab. A un accès Internet (réseau egress) et sert les
# conteneurs candidats (réseau isolé). Ainsi 'apt install' marche côté candidat
# sans leur ouvrir Internet.
FROM ubuntu:24.04
ENV DEBIAN_FRONTEND=noninteractive
RUN apt-get update && apt-get install -y --no-install-recommends apt-cacher-ng \
    && rm -rf /var/lib/apt/lists/*
EXPOSE 3142
CMD ["/usr/sbin/apt-cacher-ng","-c","/etc/apt-cacher-ng","ForeGround=1"]
