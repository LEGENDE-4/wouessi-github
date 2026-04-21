FROM node:20-alpine AS base
WORKDIR /app

# Install deps (cache layer)
COPY package*.json ./
RUN npm ci --omit=dev

# Prisma client
COPY prisma ./prisma/
RUN npx prisma generate

# App source
COPY src ./src/
COPY public ./public/

# Entrypoint
COPY docker-entrypoint.sh ./
RUN chmod +x docker-entrypoint.sh

EXPOSE 3000
ENTRYPOINT ["./docker-entrypoint.sh"]
CMD ["node", "src/index.js"]
