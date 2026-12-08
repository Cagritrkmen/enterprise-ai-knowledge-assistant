FROM node:22-alpine AS build
WORKDIR /srv
RUN npm install --global pnpm@8.3.1

COPY package.json pnpm-lock.yaml .npmrc ./
RUN pnpm install --frozen-lockfile

COPY . .
# NEXT_PUBLIC_ values are compiled into the browser bundle, so the API URL is a build argument.
ARG NEXT_PUBLIC_API_URL=http://localhost:8000
ENV NEXT_PUBLIC_API_URL=$NEXT_PUBLIC_API_URL \
    NEXT_TELEMETRY_DISABLED=1
RUN pnpm build

FROM node:22-alpine
WORKDIR /srv
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1
COPY --from=build /srv/package.json ./
COPY --from=build /srv/node_modules ./node_modules
COPY --from=build /srv/.next ./.next
COPY --from=build /srv/public ./public
# The official image ships an unprivileged "node" user.
USER node

EXPOSE 3000
CMD ["node_modules/.bin/next", "start", "--port", "3000"]
