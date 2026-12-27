FROM node:24-alpine AS build
WORKDIR /app
COPY package.json package-lock.json .npmrc ./
RUN npm ci --no-audit --no-fund
COPY . .
RUN npm run build

# .npmrc is left out here on purpose: it asks for the tools of the build.
FROM node:24-alpine AS modules
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund

FROM node:24-alpine
WORKDIR /app
ENV NODE_ENV=production PORT=80 DATA_DIR=/data
COPY --from=modules /app/node_modules ./node_modules
COPY package.json ./
COPY src ./src
COPY site ./site
COPY server ./server
COPY admin ./admin
COPY --from=build /app/dist ./dist
VOLUME /data
EXPOSE 80
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s CMD wget -qO /dev/null http://127.0.0.1/healthz || exit 1
# Starts as root only to make the volume its own, then goes on as "node": server/step-down.js
CMD ["node", "server/index.js"]
