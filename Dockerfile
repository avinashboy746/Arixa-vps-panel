# ARIXA VPS HOSTING - Production Docker Image (Panel + Auto Node Agent)
FROM node:22-bookworm-slim AS builder
WORKDIR /app
COPY package.json package-lock.json* ./
RUN npm install --no-audit --no-fund
COPY . .
RUN npm run build

FROM node:22-bookworm-slim AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=3000
ENV PANEL_HOST=0.0.0.0
ENV NODE_AGENT_HOST=127.0.0.1
ENV NODE_AGENT_PORT=9443

RUN apt-get update -qq && apt-get install -y -qq --no-install-recommends curl openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/*

COPY --from=builder /app/package.json ./
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/server.ts ./
COPY --from=builder /app/tsconfig.json ./
COPY --from=builder /app/vite.config.ts ./
COPY --from=builder /app/index.html ./
COPY --from=builder /app/.env.example ./
COPY --from=builder /app/README.md ./
COPY --from=builder /app/backend ./backend
COPY --from=builder /app/node-agent ./node-agent
COPY --from=builder /app/database ./database
COPY --from=builder /app/virtualization ./virtualization
COPY --from=builder /app/installer ./installer
COPY --from=builder /app/nginx ./nginx
COPY --from=builder /app/scripts ./scripts
COPY --from=builder /app/src ./src

RUN chmod +x /app/scripts/start-container.sh /app/scripts/arixa /app/installer/install.sh /app/installer/manager.sh

EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD curl -fsS http://127.0.0.1:3000/api/health || exit 1

CMD ["bash", "/app/scripts/start-container.sh"]
