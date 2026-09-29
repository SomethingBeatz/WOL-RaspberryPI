# Multi-stage Dockerfile optimized for Raspberry Pi (linux/arm64 & linux/amd64)
# Build Stage
FROM --platform=$BUILDPLATFORM node:22-alpine AS builder

WORKDIR /app

# Copy dependency definitions
COPY package.json ./

# Install all dependencies needed for build
RUN npm install

# Copy application source files
COPY tsconfig.json vite.config.ts index.html metadata.json ./
COPY src/ ./src/
COPY server/ ./server/
COPY server.ts ./

# Build frontend production bundle
RUN npm run build

# Production Stage
FROM node:22-alpine AS runner

WORKDIR /app

ENV NODE_ENV=production
ENV PORT=3000
ENV DATA_DIR=/app/data

# Create persistent data directory and assign ownership to non-root 'node' user
RUN mkdir -p /app/data && chown -R node:node /app

# Copy package files and install only production dependencies
COPY package.json ./
RUN npm install --omit=dev && npm cache clean --force

# Copy pre-built frontend from builder stage
COPY --from=builder /app/dist ./dist

# Copy backend TypeScript/JavaScript server code
COPY --from=builder /app/server ./server
COPY --from=builder /app/server.ts ./server.ts

# Switch to non-root user
USER node

# Expose internal app port
EXPOSE 3000

# Mount persistent SQLite data volume
VOLUME ["/app/data"]

# Run health check
HEALTHCHECK --interval=30s --timeout=5s --start-period=5s --retries=3 \
  CMD wget --no-verbose --tries=1 --spider http://127.0.0.1:3000/api/system/health || exit 1

# Start full-stack server
CMD ["npx", "tsx", "server.ts"]
