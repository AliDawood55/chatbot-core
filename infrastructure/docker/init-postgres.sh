#!/bin/sh
set -eu

psql --no-psqlrc --set=ON_ERROR_STOP=1 --username postgres --dbname "$POSTGRES_DB" <<'SQL'
\getenv runtime_password DB_RUNTIME_PASSWORD
\getenv migration_password DB_MIGRATION_PASSWORD
\getenv database_name POSTGRES_DB

BEGIN;
CREATE ROLE chatbot_runtime LOGIN PASSWORD :'runtime_password';
CREATE ROLE chatbot_migrator LOGIN PASSWORD :'migration_password';
REVOKE ALL ON DATABASE :"database_name" FROM PUBLIC;
GRANT CONNECT ON DATABASE :"database_name" TO chatbot_runtime, chatbot_migrator;
GRANT TEMPORARY ON DATABASE :"database_name" TO chatbot_migrator;
REVOKE ALL ON SCHEMA public FROM PUBLIC;

CREATE SCHEMA chatbot AUTHORIZATION chatbot_migrator;
CREATE SCHEMA chatbot_migrations AUTHORIZATION chatbot_migrator;
GRANT USAGE ON SCHEMA chatbot TO chatbot_runtime;

ALTER DEFAULT PRIVILEGES FOR ROLE chatbot_migrator IN SCHEMA chatbot
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO chatbot_runtime;
ALTER DEFAULT PRIVILEGES FOR ROLE chatbot_migrator IN SCHEMA chatbot
  GRANT USAGE, SELECT ON SEQUENCES TO chatbot_runtime;
ALTER DEFAULT PRIVILEGES FOR ROLE chatbot_migrator
  REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC;
ALTER ROLE chatbot_migrator IN DATABASE :"database_name" SET search_path TO chatbot;
ALTER ROLE chatbot_runtime IN DATABASE :"database_name" SET search_path TO chatbot;
COMMIT;
SQL
