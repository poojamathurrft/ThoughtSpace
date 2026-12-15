# Runs inside the Railway project as a cron service. Dumps Postgres over the private network
# and uploads to a Railway Bucket. pg_dump comes from the official image so it matches the server.
FROM postgres:18
RUN apt-get update \
 && apt-get install -y --no-install-recommends python3-pip ca-certificates \
 && pip install --break-system-packages --no-cache-dir awscli \
 && apt-get purge -y python3-pip && apt-get autoremove -y && rm -rf /var/lib/apt/lists/*
COPY run-backup.sh /run-backup.sh
RUN chmod +x /run-backup.sh
ENTRYPOINT []
CMD ["/run-backup.sh"]
