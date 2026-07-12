# Build Stage
FROM node:20-alpine as build

WORKDIR /app

# Copy package files and install dependencies
COPY package*.json ./
RUN npm install

# Copy source code and build the React app via Vite
COPY . .
RUN npm run build

# Production Stage (Use Nginx to serve the static files)
FROM nginx:alpine

# Copy the build output from the previous stage to Nginx's web folder
COPY --from=build /app/dist /usr/share/nginx/html

# Expose port 80 for the web server
EXPOSE 80

# Start Nginx
CMD ["nginx", "-g", "daemon off;"]