# One Dockerfile for both frontends. Build from the repo root:
#   docker build -f apps/Dockerfile --build-arg APP=store -t goalpilot-store .
FROM node:22-alpine AS build
ARG APP=store
WORKDIR /app
COPY package.json package-lock.json ./
COPY server/package.json server/
COPY apps/store/package.json apps/store/
COPY apps/admin/package.json apps/admin/
RUN npm ci --workspace apps/${APP} --include-workspace-root=false
COPY apps/shared apps/shared
COPY apps/${APP} apps/${APP}
ARG VITE_API_URL=
ARG VITE_ADMIN_URL=http://localhost:5174
ARG VITE_STORE_URL=http://localhost:5173
ENV VITE_API_URL=$VITE_API_URL VITE_ADMIN_URL=$VITE_ADMIN_URL VITE_STORE_URL=$VITE_STORE_URL
RUN npm run build -w apps/${APP}

FROM nginx:1.27-alpine
ARG APP=store
COPY apps/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/apps/${APP}/dist /usr/share/nginx/html
EXPOSE 80
