# Use Node.js 20 Alpine as the base image
FROM node:20-alpine

# Install yt-dlp (video download fallback) and FFmpeg (server-side processing)
# Alpine 3.19+ needs --break-system-packages for pip
RUN apk add --no-cache ffmpeg python3 py3-pip \
  && pip3 install --break-system-packages yt-dlp

# Set working directory
WORKDIR /app

# Copy package file (package-lock.json is in .gitignore, so it is not in GitHub — use npm install)
COPY package.json ./

# Install dependencies (use npm install since lock file is not in repo)
RUN npm install

# Copy the rest of the application code
COPY . .

# Build the application
RUN npm run build

# Expose the port the app runs on
EXPOSE 3000

# Start the application
CMD ["npm", "start"]

