FROM testatus-base:latest
RUN apt-get update && apt-get install -y --no-install-recommends util-linux \
    && rm -rf /var/lib/apt/lists/*
COPY brief.md /lab/brief.md
COPY break.sh /lab/break.sh
COPY start.sh /lab/start.sh
RUN chmod +x /lab/break.sh /lab/start.sh
