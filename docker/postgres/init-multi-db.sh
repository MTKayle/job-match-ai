#!/bin/bash
set -e
set -u

# Function to safely create a database and assign ownership
init_database() {
    local db="$1"
    echo "==> [init-multi-db] Checking/Creating database: '$db'..."

    # Check if database exists
    local db_exists
    db_exists=$(psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" -tAc "SELECT 1 FROM pg_database WHERE datname = '$db'")

    if [ "$db_exists" != "1" ]; then
        echo "==> [init-multi-db] Database '$db' does not exist. Creating with owner '$POSTGRES_USER'..."
        psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" <<-EOSQL
            CREATE DATABASE "$db" OWNER "$POSTGRES_USER";
EOSQL
    else
        echo "==> [init-multi-db] Database '$db' already exists. Ensuring owner '$POSTGRES_USER'..."
        psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" <<-EOSQL
            ALTER DATABASE "$db" OWNER TO "$POSTGRES_USER";
EOSQL
    fi

    # Grant privileges and install standard extensions
    psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$db" <<-EOSQL
        GRANT ALL PRIVILEGES ON DATABASE "$db" TO "$POSTGRES_USER";
        CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
        CREATE EXTENSION IF NOT EXISTS "pgcrypto";
        CREATE EXTENSION IF NOT EXISTS vector;
EOSQL
    echo "==> [init-multi-db] Database '$db' initialized successfully."
}

# Ensure core database and separate interview database exist
DATABASES_TO_CREATE="jobmatch,jobmatch_interview"

# Allow extending via POSTGRES_MULTIPLE_DATABASES environment variable
if [ -n "${POSTGRES_MULTIPLE_DATABASES:-}" ]; then
    DATABASES_TO_CREATE="$DATABASES_TO_CREATE,$POSTGRES_MULTIPLE_DATABASES"
fi

IFS=',' read -ra DB_ARRAY <<< "$DATABASES_TO_CREATE"
for db_name in "${DB_ARRAY[@]}"; do
    db_name=$(echo "$db_name" | xargs)
    if [ -n "$db_name" ]; then
        init_database "$db_name"
    fi
done

echo "==> [init-multi-db] All multi-databases initialized successfully."
