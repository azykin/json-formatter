FROM node:24-alpine
WORKDIR /app
ENV NODE_ENV=production HOST=0.0.0.0 PORT=8080
COPY server/ ./server/
COPY public/ ./public/
COPY scripts/release.mjs ./scripts/release.mjs
COPY test/service.test.mjs ./test/service.test.mjs
COPY README.md Dockerfile compose.yaml .dockerignore ./
RUN node scripts/release.mjs
USER node
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=4s --start-period=5s \
  CMD node -e "fetch('http://127.0.0.1:'+process.env.PORT+'/healthz').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "server/start.mjs"]
