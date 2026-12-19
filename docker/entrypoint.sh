#!/bin/sh
set -e

node ./docker/check-env.mjs

echo "Applying database migrations..."
node /prisma-cli/node_modules/prisma/build/index.js migrate deploy --schema ./prisma/schema.prisma

echo "Starting server..."
exec node server.js
