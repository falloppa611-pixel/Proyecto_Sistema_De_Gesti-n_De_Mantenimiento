FROM node:24-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --ignore-scripts
COPY tsconfig.json ./
COPY src ./src
COPY services ./services
COPY tests ./tests
COPY scripts ./scripts
RUN npm run build

FROM node:24-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts
COPY --from=build /app/dist ./dist
COPY db ./db
COPY services/notifications/db ./services/notifications/db
COPY docs/openapi.yaml ./docs/openapi.yaml
COPY docs/events ./docs/events
USER node
CMD ["node", "dist/src/server.js"]
