FROM node:22-alpine@sha256:4e5e4d771c83a7427bf92fa7706b43a3bb0e0374ff2583319a4af2e46e05e694 AS video-tools
RUN apk add --no-cache build-base pkgconf linux-headers curl xz zlib-dev
COPY docker/video-toolchain.sh /tmp/video-toolchain.sh
RUN sh /tmp/video-toolchain.sh
ENV PATH="/opt/video/bin:${PATH}" LD_LIBRARY_PATH="/opt/video/lib"

FROM video-tools AS narration-tools
ARG TOOLCHAIN_BUILD_JOBS=2
RUN apk add --no-cache cmake
COPY docker/narration-toolchain.sh /tmp/narration-toolchain.sh
RUN VIDEO_BUILD_JOBS="$TOOLCHAIN_BUILD_JOBS" sh /tmp/narration-toolchain.sh
COPY docker/whisper-model-LICENSE.txt /opt/video/models/LICENSE

FROM node:22-alpine@sha256:4e5e4d771c83a7427bf92fa7706b43a3bb0e0374ff2583319a4af2e46e05e694 AS dependencies
WORKDIR /workspace

COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/package.json
COPY apps/web/package.json apps/web/package.json
COPY apps/worker/package.json apps/worker/package.json
COPY packages/contracts/package.json packages/contracts/package.json
COPY packages/ai/package.json packages/ai/package.json
COPY packages/video/package.json packages/video/package.json
RUN npm ci

FROM dependencies AS production-dependencies
RUN npm prune --omit=dev --ignore-scripts

FROM dependencies AS builder
COPY . .
ARG NEXT_PUBLIC_API_URL=http://localhost:3001/v1
ARG LIVE_BUILD=false
ARG NEXT_PUBLIC_BETA_INVITES=false
ARG NEXT_PUBLIC_PASSWORD_RESET_ENABLED=false
ENV NEXT_PUBLIC_API_URL=$NEXT_PUBLIC_API_URL
ENV NEXT_PUBLIC_LIVE_BETA=$LIVE_BUILD
ENV NEXT_PUBLIC_BETA_INVITES=$NEXT_PUBLIC_BETA_INVITES
ENV NEXT_PUBLIC_PASSWORD_RESET_ENABLED=$NEXT_PUBLIC_PASSWORD_RESET_ENABLED
RUN if [ "$LIVE_BUILD" = "true" ]; then node scripts/live-config.mjs web-build; fi
RUN npm run build --workspace @creator-pulse/contracts \
  && npm run build --workspace @creator-pulse/ai \
  && npm run build --workspace @creator-pulse/video \
  && npm run build --workspace @creator-pulse/api \
  && npm run build --workspace @creator-pulse/worker \
  && npm run build --workspace @creator-pulse/web

FROM node:22-alpine@sha256:4e5e4d771c83a7427bf92fa7706b43a3bb0e0374ff2583319a4af2e46e05e694 AS runtime-base
WORKDIR /workspace
ENV NODE_ENV=production

RUN mkdir -p /workspace/video-media \
  && addgroup -S creatorpulse && adduser -S creatorpulse -G creatorpulse \
  && chown creatorpulse:creatorpulse /workspace/video-media
COPY --from=builder /workspace/package.json /workspace/package-lock.json ./
COPY --from=production-dependencies /workspace/node_modules ./node_modules
COPY --chown=creatorpulse:creatorpulse --from=builder /workspace/apps ./apps
COPY --from=builder /workspace/packages ./packages
COPY --from=builder /workspace/scripts ./scripts
COPY --from=builder /workspace/database ./database
COPY --from=builder /workspace/docs/database ./docs/database

USER creatorpulse

FROM runtime-base AS api
USER root
RUN apk add --no-cache libstdc++ zlib
COPY --from=video-tools /opt/video /opt/video
ENV PATH="/opt/video/bin:${PATH}" LD_LIBRARY_PATH="/opt/video/lib"
USER creatorpulse
CMD ["npm", "run", "start", "--workspace", "@creator-pulse/api"]

FROM runtime-base AS web
CMD ["npm", "run", "start", "--workspace", "@creator-pulse/web"]

FROM runtime-base AS worker
USER root
RUN apk add --no-cache libstdc++ zlib
COPY --from=narration-tools /opt/video /opt/video
ENV PATH="/opt/video/bin:${PATH}" LD_LIBRARY_PATH="/opt/video/lib"
USER creatorpulse
CMD ["npm", "run", "start", "--workspace", "@creator-pulse/worker"]
