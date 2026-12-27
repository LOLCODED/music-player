FROM node:22-alpine AS builder
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM nginx:alpine
RUN apk add --no-cache nodejs \
  && mkdir -p /var/lib/cascade \
  && ln -s /usr/share/nginx/html /var/lib/cascade/current
COPY --from=builder /app/dist /usr/share/nginx/html
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY docker/updater parts.json update-key.pub.pem /opt/updater/
COPY docker/start-updater.sh /docker-entrypoint.d/40-start-updater.sh
RUN chmod -R a+rX /opt/updater
EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
