# Build Stage
FROM node:20-slim AS build
WORKDIR /app
COPY package*.json ./
RUN npm install
COPY . .
RUN npm run build

# Production Stage
FROM nginx:stable-alpine
COPY --from=build /app/dist /usr/share/nginx/html
# Default Cloud Run port is 8080, but our nginx config will handle it
EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
