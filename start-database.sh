#!/usr/bin/env bash
# Use this script to start a docker container for a local development database

# TO RUN ON WINDOWS:
# 1. Install WSL (Windows Subsystem for Linux) - https://learn.microsoft.com/en-us/windows/wsl/install
# 2. Install Docker Desktop or Podman Deskop
# - Docker Desktop for Windows - https://docs.docker.com/docker-for-windows/install/
# - Podman Desktop - https://podman.io/getting-started/installation
# 3. Open WSL - `wsl`
# 4. Run this script - `./start-database.sh`

# On Linux and macOS you can run this script directly - `./start-database.sh`

# import env variables from .env
if [ ! -f .env ]; then
  echo "Missing .env. Run: cp .env.example .env"
  exit 1
fi

set -a
source .env

DB_PASSWORD=$(echo "$DATABASE_URL" | awk -F':' '{print $3}' | awk -F'@' '{print $1}')
DB_PORT=$(echo "$DATABASE_URL" | awk -F':' '{print $4}' | awk -F'\/' '{print $1}')
DB_NAME=$(echo "$DATABASE_URL" | awk -F'/' '{print $4}')
DB_CONTAINER_NAME="$DB_NAME-postgres"

if ! [ -x "$(command -v docker)" ] && ! [ -x "$(command -v podman)" ]; then
  echo -e "Docker or Podman is not installed. Please install docker or podman and try again.\nDocker install guide: https://docs.docker.com/engine/install/\nPodman install guide: https://podman.io/getting-started/installation"
  exit 1
fi

# determine which docker command to use
if [ -x "$(command -v docker)" ]; then
  DOCKER_CMD="docker"
elif [ -x "$(command -v podman)" ]; then
  DOCKER_CMD="podman"
fi

if ! $DOCKER_CMD info > /dev/null 2>&1; then
  echo "$DOCKER_CMD daemon is not running. Please start $DOCKER_CMD and try again."
  exit 1
fi

CONTAINER_STATE="none"
if [ "$($DOCKER_CMD ps -q -f name=$DB_CONTAINER_NAME)" ]; then
  CONTAINER_STATE="running"
elif [ "$($DOCKER_CMD ps -q -a -f name=$DB_CONTAINER_NAME)" ]; then
  CONTAINER_STATE="stopped"
fi

# The port check only matters when we are about to bind the port ourselves.
if [ "$CONTAINER_STATE" != "running" ]; then
  if command -v nc >/dev/null 2>&1; then
    if nc -z localhost "$DB_PORT" 2>/dev/null; then
      echo "Port $DB_PORT is already in use."
      exit 1
    fi
  else
    echo "Warning: Unable to check if port $DB_PORT is already in use (netcat not installed)"
    if [ -t 0 ]; then
      read -p "Do you want to continue anyway? [y/N]: " -r REPLY
      if ! [[ $REPLY =~ ^[Yy]$ ]]; then
        echo "Aborting."
        exit 1
      fi
    fi
  fi
fi

if [ "$CONTAINER_STATE" = "running" ]; then
  echo "Database container '$DB_CONTAINER_NAME' already running"
elif [ "$CONTAINER_STATE" = "stopped" ]; then
  $DOCKER_CMD start "$DB_CONTAINER_NAME"
  echo "Existing database container '$DB_CONTAINER_NAME' started"
else
  CONTAINER_STATE="new"
fi

if [ "$CONTAINER_STATE" = "new" ]; then
  if [ "$DB_PASSWORD" = "password" ]; then
    echo "You are using the default database password"
    read -p "Should we generate a random password for you? [y/N]: " -r REPLY
    if ! [[ $REPLY =~ ^[Yy]$ ]]; then
      echo "Please change the default password in the .env file and try again"
      exit 1
    fi
    # Generate a random URL-safe password
    DB_PASSWORD=$(openssl rand -base64 12 | tr '+/' '-_')
    if [[ "$(uname)" == "Darwin" ]]; then
      # macOS requires an empty string to be passed with the `i` flag
      sed -i '' "s#:password@#:$DB_PASSWORD@#" .env
    else
      sed -i "s#:password@#:$DB_PASSWORD@#" .env
    fi
  fi

  $DOCKER_CMD run -d \
    --name $DB_CONTAINER_NAME \
    -e POSTGRES_USER="postgres" \
    -e POSTGRES_PASSWORD="$DB_PASSWORD" \
    -e POSTGRES_DB="$DB_NAME" \
    -p "$DB_PORT":5432 \
    docker.io/postgres || {
    echo "Failed to create database container '$DB_CONTAINER_NAME'"
    exit 1
  }
  echo "Database container '$DB_CONTAINER_NAME' was successfully created"
fi

echo "Waiting for Postgres in '$DB_CONTAINER_NAME'..."
for _ in $(seq 1 30); do
  if $DOCKER_CMD exec "$DB_CONTAINER_NAME" pg_isready -U postgres -d "$DB_NAME" >/dev/null 2>&1 \
    && $DOCKER_CMD exec "$DB_CONTAINER_NAME" psql -U postgres -d "$DB_NAME" -c 'select 1' >/dev/null 2>&1; then
    echo "Postgres is ready"
    exit 0
  fi
  sleep 1
done
echo "Timed out after 30s waiting for Postgres in '$DB_CONTAINER_NAME'"
exit 1
