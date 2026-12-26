#!/bin/bash
# PANNE : ligne invalide dans sudoers (visudo la refuserait).
echo "candidat ALL=(ALL) NOPASS: ALL" >> /etc/sudoers   # 'NOPASS' invalide (NOPASSWD attendu)
echo "Defaults !!bad_directive" >> /etc/sudoers
