FROM node:24-bookworm-slim
ENV NODE_ENV=production
WORKDIR /app/backend
COPY backend/package*.json ./
RUN npm ci --omit=dev
COPY backend/ ./
# Catalogue des scénarios accessible au backend (aussi montable en volume).
COPY lab/ /app/lab/
EXPOSE 5000
CMD ["node","src/index.js"]
