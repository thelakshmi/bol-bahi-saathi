FROM node:20-alpine
WORKDIR /app
# Inside a container HOSTNAME defaults to the container id; force all interfaces
# so `docker compose up -p` port publishing can reach the app.
ENV HOSTNAME=0.0.0.0
COPY package*.json ./
RUN npm install
COPY . .
RUN npm run build
EXPOSE 3000
CMD ["npm", "start"]
