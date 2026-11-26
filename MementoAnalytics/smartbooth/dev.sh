#!/bin/sh
set -eu

cd "$(dirname "$0")"

if [ ! -f .env ]; then
    (
        umask 077
        db_password=$(openssl rand -hex 24)
        jwt_secret=$(openssl rand -hex 32)
        admin_password=$(openssl rand -hex 12)
        printf 'SMARTBOOTH_DB_PASSWORD=%s\nJWT_SECRET=%s\nSMARTBOOTH_ADMIN_PASSWORD=%s\n' \
            "$db_password" "$jwt_secret" "$admin_password" > .env
    )
fi

docker compose up --build -d --wait
