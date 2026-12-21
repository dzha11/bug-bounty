#!/bin/sh
# Runs once, when the database volume is first created (after 10-test-db.sql).
#
# Least privilege (NFR-03 AC3, OWASP ASVS 1.4 / 14.x): the API does not connect as the database
# owner. It connects as APP_DB_USER, which can read and write rows but can't create, alter or
# drop tables. Migrations run as the owner (POSTGRES_USER) before the API starts.
# Later migrations take rights away from this user for single tables, e.g.
#   REVOKE UPDATE, DELETE ON audit_log FROM cyberhunt_app;   (append-only audit log, T18)
set -eu

: "${APP_DB_USER:=cyberhunt_app}"
: "${APP_DB_PASSWORD:?APP_DB_PASSWORD is not set}"

psql -v ON_ERROR_STOP=1 \
  -v app_user="$APP_DB_USER" -v app_password="$APP_DB_PASSWORD" -v owner="$POSTGRES_USER" -v db="$POSTGRES_DB" \
  --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" <<'SQL'
CREATE ROLE :"app_user" LOGIN PASSWORD :'app_password'
  NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION;

-- Connect and use the schema, but never create objects in it.
GRANT CONNECT ON DATABASE :"db" TO :"app_user";
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
GRANT USAGE ON SCHEMA public TO :"app_user";

-- Row access to every table the owner creates from now on (all migrations run as the owner).
ALTER DEFAULT PRIVILEGES FOR ROLE :"owner" IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO :"app_user";
ALTER DEFAULT PRIVILEGES FOR ROLE :"owner" IN SCHEMA public
  GRANT USAGE, SELECT ON SEQUENCES TO :"app_user";
SQL
