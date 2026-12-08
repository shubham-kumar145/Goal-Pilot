# Build from the repo root:  docker build -f server/Dockerfile -t goalpilot-api .
FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY server/package.json server/
COPY apps/store/package.json apps/store/
COPY apps/admin/package.json apps/admin/
RUN npm ci --workspace server --include-workspace-root=false
COPY server server
RUN npm run build -w server

FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY package.json package-lock.json ./
COPY server/package.json server/
COPY apps/store/package.json apps/store/
COPY apps/admin/package.json apps/admin/
RUN npm ci --workspace server --omit=dev --include-workspace-root=false
COPY --from=build /app/server/dist server/dist
WORKDIR /app/server
EXPOSE 4000
HEALTHCHECK CMD wget -qO- http://localhost:4000/api/v1/health || exit 1
CMD ["node", "dist/index.js"]
