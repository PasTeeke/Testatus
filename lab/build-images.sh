#!/bin/bash
# Construit l'image de base puis toutes les images de scénarios.
set -e
cd "$(dirname "$0")"
echo "== Image de base =="
docker build -t testatus-base:latest ./base
echo "== Image de base systemd =="
docker build -t testatus-base-systemd:latest ./base-systemd
for dir in scenarios/*/; do
  id="$(basename "$dir")"
  echo "== Scénario : $id =="
  docker build -t "testatus-${id}:latest" "$dir"
done
echo "Toutes les images sont prêtes."
