#!/bin/bash
# Script non exécutable + mauvais shebang + cron pointant dessus.
cat > /opt/heartbeat.sh <<'S'
!/bin/bash
date >> /var/log/heartbeat.log
S
chmod 644 /opt/heartbeat.sh            # pas exécutable (panne 1)
touch /var/log/heartbeat.log && chown root:root /var/log/heartbeat.log && chmod 600 /var/log/heartbeat.log
echo "* * * * * candidat /opt/heartbeat.sh" > /etc/cron.d/heartbeat   # candidat ne peut pas écrire le log (panne 2)
chmod 644 /etc/cron.d/heartbeat
