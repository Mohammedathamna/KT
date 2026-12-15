# Nightly backup job (decision 0016, item 7): pg_dump 16 + restic.
FROM postgres:16-alpine
RUN apk add --no-cache restic curl
COPY backup.sh restore.sh /usr/local/bin/
ENTRYPOINT ["/usr/local/bin/backup.sh"]
