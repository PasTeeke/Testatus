#!/bin/bash
# Deux pannes SSH cumulées :
# 1) PasswordAuthentication désactivé (interdit les connexions par mot de passe)
# 2) Port changé de 22 à 2222 sans en informer personne
sed -i 's/^#*PasswordAuthentication.*/PasswordAuthentication no/' /etc/ssh/sshd_config
sed -i 's/^#*Port .*/Port 2222/' /etc/ssh/sshd_config
echo "PermitRootLogin no" >> /etc/ssh/sshd_config
# Le mot de passe candidat est fixé pour le test
echo "candidat:Testatus2024!" | chpasswd
