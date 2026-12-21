# OmniChat AI: the React app and the Express API in one image.
#   docker build -t omnichat-ai .
#   docker run -p 5002:5002 --env-file .env omnichat-ai
# or with MySQL: docker compose up -d --build

# 1. Build the frontend
FROM node:22-bookworm-slim AS web
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY index.html vite.config.js tailwind.config.js postcss.config.js ./
COPY public ./public
COPY src ./src
RUN npm run build

# 2. Install the server's production dependencies
FROM node:22-bookworm-slim AS server-deps
WORKDIR /app/server
COPY server/package.json server/package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund

# 3. Runtime image
FROM node:22-bookworm-slim
ENV NODE_ENV=production \
    PORT=5002
WORKDIR /app
COPY --from=server-deps /app/server/node_modules ./server/node_modules
COPY server ./server
COPY --from=web /app/dist ./dist
RUN rm -rf server/tests \
    && mkdir -p server/uploads \
    && chown -R node:node server/uploads
USER node
EXPOSE 5002
VOLUME ["/app/server/uploads"]
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||5002)+'/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "server/server.js"]
