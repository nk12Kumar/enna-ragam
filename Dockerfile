# Enna Ragam? — self-hosted API + PWA
FROM node:24-alpine

WORKDIR /app
ENV NODE_ENV=production HOST=0.0.0.0 PORT=5181

# Dependencies first for layer caching
COPY package.json package-lock.json* ./
RUN npm ci --omit=dev=false

COPY . .
RUN npm run build

# The library JSON is committed, so the container can seed itself on first boot.
ENV ENNA_DATA_DIR=/app/data
VOLUME ["/app/data"]
EXPOSE 5181

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||5181)+'/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "server/index.mjs"]
