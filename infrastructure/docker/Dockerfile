FROM node:24.17.0-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json tsconfig.base.json ./
COPY apps/backend/package.json apps/backend/
COPY apps/frontend/package.json apps/frontend/
COPY packages/chatbot-engine/package.json packages/chatbot-engine/
COPY packages/shared/package.json packages/shared/
RUN npm ci --no-audit
COPY apps/backend apps/backend
COPY apps/frontend apps/frontend
COPY packages/chatbot-engine packages/chatbot-engine
RUN npm run build

FROM build AS runtime-dependencies
RUN npm prune --omit=dev --workspace=@chatbot-core/backend --no-audit

FROM node:24.17.0-bookworm-slim AS backend
WORKDIR /app
COPY --from=runtime-dependencies /app/node_modules ./node_modules
COPY --from=build /app/apps/backend/package.json ./apps/backend/
COPY --from=build /app/apps/backend/dist ./apps/backend/dist
COPY --from=build /app/packages/chatbot-engine/package.json ./packages/chatbot-engine/
COPY --from=build /app/packages/chatbot-engine/dist ./packages/chatbot-engine/dist
COPY database/migrations ./database/migrations
USER node
EXPOSE 3000
CMD ["node", "apps/backend/dist/index.js"]

FROM nginx:1.30.9-alpine AS frontend
COPY infrastructure/nginx/default.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/apps/frontend/dist /usr/share/nginx/html
