# Production images. The API image holds runtime packages only and runs as an ordinary user.
FROM node:24-bookworm-slim AS base
WORKDIR /workspace
RUN npm install -g corepack@0.36.0 && corepack enable
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/web/package.json apps/web/package.json
COPY apps/api/package.json apps/api/package.json
COPY packages/domain/package.json packages/domain/package.json

FROM base AS web-build
RUN corepack pnpm install --frozen-lockfile
COPY apps/web ./apps/web
COPY packages ./packages
RUN NODE_ENV=production corepack pnpm --filter @apartment/web build

FROM base AS api-deps
RUN corepack pnpm install --frozen-lockfile --prod --filter "@apartment/api..."

FROM node:24-bookworm-slim AS api
WORKDIR /workspace/apps/api
ENV NODE_ENV=production
COPY --from=api-deps /workspace /workspace
COPY packages/domain/src /workspace/packages/domain/src
COPY apps/api/src ./src
COPY apps/api/assets ./assets
COPY apps/api/drizzle ./drizzle
COPY apps/api/scripts/migrate.ts apps/api/scripts/line-outbox-worker.ts ./scripts/
COPY apps/api/tsconfig.json ./
COPY docs/help-knowledge /workspace/docs/help-knowledge
RUN install -d -o node -g node -m 0700 /data/evidence
USER node
EXPOSE 8088
CMD ["node","--import","tsx","src/index.ts"]

FROM nginx:1.29-alpine AS web
COPY infra/nginx.production.conf /etc/nginx/nginx.conf
COPY --from=web-build /workspace/apps/web/dist /usr/share/nginx/html
USER nginx
EXPOSE 8080
