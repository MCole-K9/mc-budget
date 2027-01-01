# ---- Build stage ----
# Runs on the build machine's own platform: its output is plain JavaScript, so one build serves
# every target platform.
FROM --platform=$BUILDPLATFORM oven/bun:1 AS builder
WORKDIR /app

COPY package.json bun.lock ./
COPY patches ./patches
RUN bun install --frozen-lockfile

COPY . .
RUN bun run build

# ---- Production dependencies ----
FROM --platform=$BUILDPLATFORM oven/bun:1 AS deps
WORKDIR /app

COPY package.json bun.lock ./
COPY patches ./patches
RUN bun install --frozen-lockfile --production --ignore-scripts

# ---- Production stage ----
FROM node:22-alpine
WORKDIR /app

COPY --from=builder /app/build ./build
COPY --from=builder /app/package.json ./
COPY --from=deps /app/node_modules ./node_modules
COPY LICENSE ./

ENV NODE_ENV=production
ENV PORT=3000
EXPOSE 3000

CMD ["node", "build"]
