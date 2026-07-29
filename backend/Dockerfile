# Dockerfile del backend MatchSpot (Node.js + Express)
FROM node:20-alpine

WORKDIR /app

# Copiamo solo i file di manifest prima per sfruttare la cache dei layer Docker:
# se non cambiano le dipendenze, "npm install" non viene rieseguito ad ogni build.
COPY package.json ./
RUN npm install --omit=dev

# Copiamo il resto del codice sorgente
COPY . .

ENV PORT=4000
EXPOSE 4000

# Health check nativo del container: Docker marchera' il container come
# "unhealthy" se l'endpoint /api/health smette di rispondere correttamente.
HEALTHCHECK --interval=15s --timeout=5s --start-period=20s --retries=5 \
  CMD wget --no-verbose --tries=1 --spider http://localhost:4000/api/health || exit 1

CMD ["node", "index.js"]
