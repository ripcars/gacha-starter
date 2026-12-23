# The starter as a container: `docker build -t ripcars-starter .`, then
#   docker run -p 3000:3000 -e RIPCARS_API_KEY=rc_test_… ripcars-starter
# RIPCARS_API_KEY, RIPCARS_API_URL and RIPCARS_WEBHOOK_SECRET are read when a
# request comes in, so one image serves any key. NEXT_PUBLIC_SOLANA_RPC goes
# into the browser bundle, so it is a BUILD argument.
#
# Debian, not Alpine: the lockfile carries Next's glibc binaries.
FROM node:22-bookworm-slim AS build
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
ARG NEXT_PUBLIC_SOLANA_RPC=
ENV NEXT_PUBLIC_SOLANA_RPC=$NEXT_PUBLIC_SOLANA_RPC
RUN npm run build && npm prune --omit=dev

FROM node:22-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3000 HOSTNAME=0.0.0.0
COPY --from=build --chown=node:node /app/package.json /app/next.config.ts ./
COPY --from=build --chown=node:node /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/.next ./.next
USER node
EXPOSE 3000
CMD ["node_modules/.bin/next", "start", "-p", "3000"]
