#!/bin/bash
# SSH doit tourner pour qu'on puisse voir qu'il écoute sur le mauvais port.
service ssh start 2>/dev/null || service sshd start 2>/dev/null || true
