# syntax=docker/dockerfile:1

FROM node:24-alpine AS client-builder
WORKDIR /app/client
COPY client/package*.json ./
RUN npm ci
COPY client/ ./
RUN npm run build

FROM node:24-alpine AS admin-panel-builder
WORKDIR /app/admin-panel
COPY admin-panel/package*.json admin-panel/.npmrc ./
RUN npm ci
COPY admin-panel/ ./
RUN npm run build

FROM node:24-alpine AS builder
WORKDIR /app/backend
COPY backend/package*.json backend/.npmrc ./
RUN npm ci
COPY backend/prisma ./prisma
COPY backend/prisma.config.ts ./
RUN DATABASE_URL=postgresql://build:build@localhost:5432/build npx prisma generate
COPY backend/ ./
RUN npm run build

FROM node:24-alpine AS runner
RUN apk upgrade --no-cache
WORKDIR /app/backend
COPY backend/package*.json backend/.npmrc ./
RUN npm ci --omit=dev
COPY backend/prisma ./prisma
COPY backend/prisma.config.ts ./
RUN DATABASE_URL=postgresql://build:build@localhost:5432/build npx prisma generate
COPY --from=builder /app/backend/dist ./dist
COPY --from=client-builder /app/client/dist /app/client/dist
COPY --from=admin-panel-builder /app/admin-panel/dist /app/admin-panel/dist
RUN mkdir -p /app/backend/uploads
EXPOSE 8080
CMD ["sh", "-c", "npx prisma migrate deploy && node dist/main"]
