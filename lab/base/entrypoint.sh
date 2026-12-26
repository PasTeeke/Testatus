#!/bin/bash
# Entrypoint commun à toutes les épreuves.
set +e
BASE="${TTYD_BASE:-/}"

# 1) Introduit la panne propre au scénario (exécuté en root).
[ -x /lab/break.sh ] && /lab/break.sh

# 2) Démarre les services nécessaires (nginx, app, cron…) en arrière-plan.
[ -x /lab/start.sh ] && /lab/start.sh

# 3) Message d'accueil dans le terminal.
cat > /etc/motd <<MOTD
================================================================
  Épreuve technique — environnement de diagnostic
  Tu disposes d'un shell root (via sudo). Diagnostique et répare.
  Le sujet exact t'est communiqué par l'examinateur / la page.
================================================================
MOTD

# 4) Terminal web dans une session tmux PERSISTANTE : le shell et l'enregistrement
#    survivent aux rechargements du terminal (reconnexion = ré-attache au tmux).
cat > /usr/local/bin/lab-shell <<'LS'
#!/bin/bash
export LANG=en_US.UTF-8 LC_ALL=en_US.UTF-8
cat /etc/motd 2>/dev/null
if [ "${AS_ROOT:-0}" = "1" ]; then exec bash; else exec su - candidat; fi
LS
chmod +x /usr/local/bin/lab-shell

# Masquer la barre tmux + UTF-8 + terminal plein écran. Pas de "mouse on" : il
# casse le collage multi-lignes (le scroll est géré nativement par le navigateur).
cat > /etc/tmux.conf <<'TMUX'
set -g status off
set -g default-terminal "xterm-256color"
set -g window-size latest
setw -g aggressive-resize on
set -g history-limit 10000
set -g assume-paste-time 0
# Terminal "simple" : neutraliser tmux côté candidat (pas de split, pas de
# navigation, pas de préfixe) pour un copier-coller qui ne casse jamais.
unbind-key -a
set -g prefix None
set -g prefix2 None
# La page change la molette en Maj+Page préc./suiv. : remonter la sortie, ou défiler dans less et vim.
# Une touche quelconque ramène à l'invite.
setw -g mode-keys emacs
bind-key -n S-PPage if-shell -F "#{alternate_on}" "send-keys -N 3 Up" "copy-mode -e ; send-keys -X -N 3 scroll-up"
bind-key -n S-NPage if-shell -F "#{alternate_on}" "send-keys -N 3 Down"
bind-key -T copy-mode S-PPage send-keys -X -N 3 scroll-up
bind-key -T copy-mode S-NPage send-keys -X -N 3 scroll-down
bind-key -n F12 if-shell -F 0 ""
bind-key -T copy-mode F12 send-keys -X cancel
bind-key -T copy-mode Any send-keys -X cancel \; send-keys
TMUX
# Bracketed paste : un bloc collé est inséré tel quel (pas d'exécution ligne à ligne
# ni de perte de caractères), on valide ensuite avec Entrée.
printf 'set enable-bracketed-paste on\n' > /etc/inputrc
export LANG=en_US.UTF-8 LC_ALL=en_US.UTF-8
if command -v asciinema >/dev/null 2>&1 && [ -n "$REC_FILE" ]; then
  CMD="asciinema rec -q --overwrite -t \"${REC_TITLE:-session}\" \"$REC_FILE\" -c /usr/local/bin/lab-shell"
else
  CMD="/usr/local/bin/lab-shell"
fi
# tmux -u : force UTF-8 ; new-session -A : crée puis ré-attache (persistant).
exec ttyd -p 7681 -b "$BASE" -W -t fontSize=15 -t 'theme={"background":"#15171b"}' \
     tmux -u new-session -A -s lab -n shell "$CMD"
