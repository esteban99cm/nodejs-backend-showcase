# ─── Dockerfile ───────────────────────────────────────────────────────────────
#
# DECISION: Multi-stage build for minimal production image.
#
# WHY MULTI-STAGE?
#   - Stage 1 (builder): includes TypeScript, devDependencies — big image
#   - Stage 2 (runner): only production deps + compiled JS — small image
#   - Result: ~150MB instead of ~400MB
#
# SECURITY:
#   - Non-root user (node:node)
#   - No devDependencies in production
#   - Alpine base for smaller attack surface
#
# LAYER OPTIMIZATION:
#   - COPY package*.json first → npm install → COPY source
#   - This caches node_modules unless package.json changes
# ──────────────────────────────────────────────────────────────────────────────

# ── Stage 1: Build ────────────────────────────────────────────────────────────
FROM node:22-alpine AS builder

WORKDIR /app

# Install dependencies first (cache layer)
COPY package*.json ./
RUN npm ci

# Copy source and build
COPY tsconfig.json ./
COPY src/ ./src/
RUN npm run build

# ── Stage 2: Production ──────────────────────────────────────────────────────
FROM node:22-alpine AS runner

WORKDIR /app

# Security: run as non-root user
USER node

# Copy only production artifacts
COPY --chown=node:node package*.json ./
RUN npm ci --omit=dev

COPY --chown=node:node --from=builder /app/dist ./dist

# Health check
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s \
  CMD wget --no-verbose --tries=1 --spider http://localhost:3000/health || exit 1

EXPOSE 3000

CMD ["node", "dist/index.js"]
