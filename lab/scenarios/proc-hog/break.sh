#!/bin/bash
# Un service applicatif "emballé" (runaway) qui consomme tout le CPU, relancé
# automatiquement par cron chaque minute. Tourne sous appsvc (non-root).
cat > /usr/local/bin/cruncher.sh <<'S'
#!/bin/bash
while true; do :; done
S
chmod 755 /usr/local/bin/cruncher.sh
# Cron sans condition : relance systématiquement toutes les minutes.
# Tuer le processus seul ne suffit pas — il faut aussi neutraliser le cron.
echo "* * * * * appsvc pkill -f cruncher.sh 2>/dev/null; /usr/local/bin/cruncher.sh &" > /etc/cron.d/cruncher
chmod 644 /etc/cron.d/cruncher
