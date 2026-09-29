# Multi-stage Dockerfile optimized for Raspberry Pi (ARM64) and x86_64 (AMD64)
# Stage 1: Build the frontend SPA
FROM node:22-alpine AS builder

WORKDIR /app

# Copy dependency manifests & npm configuration
COPY package.json .npmrc* ./

# Install all dependencies with legacy peer dependency resolution
RUN npm install --legacy-peer-deps

# Copy configuration and source files
COPY tsconfig.json vite.config.ts index.html metadata.json ./
COPY src/ ./src/
COPY server/ ./server/
COPY server.ts ./

# Compile Vite client bundle
RUN npm run build

# Stage 2: Minimal Production Runtime
FROM node:22-alpine AS runner

WORKDIR /app

ENV NODE_ENV=production
ENV PORT=3000
ENV DATA_DIR=/app/data

# Ensure data directory exists and has permissions for node user
RUN mkdir -p /app/data && chown -R node:node /app

# Copy dependency manifests
COPY package.json .npmrc* ./

# Install production dependencies safely with legacy-peer-deps
RUN npm install --omit=dev --legacy-peer-deps && npm cache clean --force

# Copy pre-compiled frontend assets from builder
COPY --from=builder /app/dist ./dist

# Copy backend TypeScript source files
COPY --from=builder /app/server ./server
COPY --from=builder /app/server.ts ./server.ts

# Switch to non-root user for security
USER node

# Expose container internal port
EXPOSE 3000

# Mount persistent data directory outside container
VOLUME ["/app/data"]

# Health check
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget --no-verbose --tries=1 --spider http://127.0.0.1:3000/api/system/health || exit 1

# Launch full-stack server
CMD ["npx", "tsx", "server.ts"]
