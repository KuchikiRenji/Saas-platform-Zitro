# ---------- Builder ----------
  FROM node:20-alpine AS builder

  RUN apk add --no-cache ffmpeg python3 py3-pip fontconfig ttf-dejavu \
    && pip3 install --break-system-packages -U yt-dlp
  
  WORKDIR /app
  
  # Copy everything needed for build (server/ytDlpTikTokDownload.js and server/clockworksTikTokDownload.js are optional; logic is inlined in server.js)
  COPY . .
  
  # Install all deps (postinstall runs here)
  RUN npm install
  
  # Build frontend
  RUN npm run build
  
  
  # ---------- Runtime ----------
  FROM node:20-alpine
  
  RUN apk add --no-cache ffmpeg python3 py3-pip fontconfig ttf-dejavu \
    && pip3 install --break-system-packages -U yt-dlp
  
  WORKDIR /app
  
  # Copy only what runtime needs (server.js imports from ./server/*)
  COPY --from=builder /app/package.json ./
  COPY --from=builder /app/node_modules ./node_modules
  COPY --from=builder /app/dist ./dist
  COPY --from=builder /app/public ./public
  COPY --from=builder /app/server.js ./server.js
  COPY --from=builder /app/server ./server

  EXPOSE 3000
  CMD ["node", "server.js"]
  