#!/bin/bash
# Récupère TTYD_BASE depuis l'environnement du conteneur (PID 1) et lance ttyd.
BASE="$(tr '\0' '\n' < /proc/1/environ | sed -n 's/^TTYD_BASE=//p')"
AS_ROOT="$(tr '\0' '\n' < /proc/1/environ | sed -n 's/^AS_ROOT=//p')"
REC_FILE="$(tr '\0' '\n' < /proc/1/environ | sed -n 's/^REC_FILE=//p')"
REC_TITLE="$(tr '\0' '\n' < /proc/1/environ | sed -n 's/^REC_TITLE=//p')"
cat > /etc/motd <<MOTD
================================================================
  Épreuve technique (systemd) — shell root via sudo.
  Utilise systemctl / journalctl pour diagnostiquer.
================================================================
MOTD
if [ "${AS_ROOT:-0}" = "1" ]; then INNER="cat /etc/motd; exec bash"; else INNER="cat /etc/motd; exec su - candidat"; fi
cat > /usr/local/bin/lab-shell <<LS
#!/bin/bash
export LANG=en_US.UTF-8 LC_ALL=en_US.UTF-8
${INNER}
LS
chmod +x /usr/local/bin/lab-shell
if command -v asciinema >/dev/null 2>&1 && [ -n "$REC_FILE" ]; then
  CMD="asciinema rec -q --overwrite -t \"${REC_TITLE:-session}\" \"$REC_FILE\" -c /usr/local/bin/lab-shell"
else
  CMD="/usr/local/bin/lab-shell"
fi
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
printf 'set enable-bracketed-paste on\n' > /etc/inputrc
# systemd ne définit pas HOME, sans quoi asciinema s'arrête et le terminal se ferme.
export HOME=/root LANG=en_US.UTF-8 LC_ALL=en_US.UTF-8
exec /usr/local/bin/ttyd -p 7681 -b "${BASE:-/}" -W -t fontSize=15 -t 'theme={"background":"#15171b"}' tmux -u new-session -A -s lab -n shell "$CMD"
