FROM node:22-alpine AS build
WORKDIR /app
# Every workspace manifest with the lockfile: npm ci installs exactly what
# package-lock.json pins, and fails if it is out of date.
COPY package.json package-lock.json ./
COPY packages/shared/package.json packages/shared/package.json
COPY packages/backend/package.json packages/backend/package.json
COPY packages/frontend/package.json packages/frontend/package.json
# Only what is needed to compile shared and backend. No install scripts: the
# root postinstall would build shared before its sources are copied, and no
# native module has to run here.
RUN npm ci --ignore-scripts --workspace packages/shared --workspace packages/backend
COPY packages/shared packages/shared
COPY packages/backend packages/backend
RUN npm run build --workspace packages/shared \
 && npm run build --workspace packages/backend

FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY package.json package-lock.json ./
COPY packages/shared/package.json packages/shared/package.json
COPY packages/backend/package.json packages/backend/package.json
COPY packages/frontend/package.json packages/frontend/package.json
# Runtime dependencies of the backend only (no TypeScript, linters or test
# tools). Install scripts are skipped because the root postinstall needs
# TypeScript; bcrypt is then rebuilt on its own to fetch its native binary.
RUN npm ci --omit=dev --ignore-scripts --workspace packages/backend \
 && npm rebuild bcrypt \
 && npm cache clean --force
# Compiled code and the files read at runtime, without the TypeScript sources.
COPY --from=build /app/packages/shared/dist packages/shared/dist
COPY --from=build /app/packages/backend/dist packages/backend/dist
COPY packages/backend/data packages/backend/data
WORKDIR /app/packages/backend
EXPOSE 4000
USER node
# Lets `docker ps` and docker compose report whether the API answers.
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --start-interval=2s --retries=3 \
  CMD ["node", "-e", "fetch(`http://127.0.0.1:${process.env.PORT ?? 4000}/api/health`).then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))"]
CMD ["node", "dist/index.js"]
