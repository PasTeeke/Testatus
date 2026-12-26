FROM testatus-base:latest
RUN sed -i 's/^#*PermitRootLogin.*/PermitRootLogin no/' /etc/ssh/sshd_config \
    && sed -i 's/^#*PasswordAuthentication.*/PasswordAuthentication yes/' /etc/ssh/sshd_config
COPY brief.md /lab/brief.md
COPY break.sh /lab/break.sh
COPY start.sh /lab/start.sh
RUN chmod +x /lab/break.sh /lab/start.sh
