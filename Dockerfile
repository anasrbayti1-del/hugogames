FROM node:22-alpine
WORKDIR /app
COPY package.json ./
COPY node_modules ./node_modules
COPY server ./server
COPY scripts ./scripts
COPY public ./public
RUN mkdir data && chown node data
USER node
ENV DATA_DIR=/app/data HOST=0.0.0.0
EXPOSE 3000
HEALTHCHECK CMD wget -qO- http://127.0.0.1:3000/api/health || exit 1
CMD ["node", "--disable-warning=ExperimentalWarning", "server/index.js"]
