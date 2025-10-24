# ---- Base stage: build dependencies ----
FROM node:22 AS build

# Set working directory
WORKDIR /app

# Copy package files and install only production dependencies
COPY package*.json ./
RUN npm ci --omit=dev

# Copy app source code
COPY . .

# ---- Runtime stage ----
FROM node:22

# Set working directory
WORKDIR /app

# Copy only necessary files from build stage
COPY --from=build /app /app

# Use non-root user for security
RUN addgroup --system appgroup && adduser --system appuser --ingroup appgroup
USER appuser

# Expose your WebSocket port
EXPOSE 9001

# Set NODE_ENV to production
ENV NODE_ENV=production

# Run the app
CMD ["node", "dist/index.js"]

HEALTHCHECK --interval=30s --timeout=3s CMD wget -qO- http://localhost:3000/health || exit 1