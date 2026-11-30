# syntax=docker/dockerfile:1
FROM node:24-slim AS build
WORKDIR /app
COPY package.json package-lock.json tsconfig.base.json ./
COPY packages/core/package.json packages/core/
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
RUN npm ci --workspace @ghartrack/api --include-workspace-root=false
COPY packages/core packages/core
COPY apps/api apps/api
RUN npm run build -w @ghartrack/api

FROM node:24-slim AS runtime
ENV NODE_ENV=production PORT=8787 DATA_DIR=/data
WORKDIR /app
COPY apps/api/package.json ./api.package.json
# install only runtime dependencies (the shared core package is bundled into dist/server.mjs)
RUN node -e "const p=require('./api.package.json');require('fs').writeFileSync('package.json',JSON.stringify({name:p.name,type:'module',dependencies:p.dependencies}))" \
 && npm install --omit=dev --no-audit --no-fund && npm cache clean --force && rm api.package.json
COPY --from=build /app/apps/api/dist ./dist
RUN mkdir -p /data && chown -R node:node /data
USER node
VOLUME ["/data"]
EXPOSE 8787
HEALTHCHECK --interval=15s --timeout=3s --start-period=10s CMD node -e "fetch('http://localhost:8787/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "dist/server.mjs"]
