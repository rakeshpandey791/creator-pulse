FROM node:22-alpine AS video-tools
RUN apk add --no-cache build-base pkgconf linux-headers curl xz zlib-dev
COPY docker/video-toolchain.sh /tmp/video-toolchain.sh
RUN sh /tmp/video-toolchain.sh
ENV PATH="/opt/video/bin:${PATH}" LD_LIBRARY_PATH="/opt/video/lib"

FROM video-tools AS narration-tools
RUN apk add --no-cache cmake
COPY docker/narration-toolchain.sh /tmp/narration-toolchain.sh
RUN sh /tmp/narration-toolchain.sh
COPY docker/whisper-model-LICENSE.txt /opt/video/models/LICENSE
RUN curl -fsSL --connect-timeout 30 --max-time 300 https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-base.bin -o /opt/video/models/ggml-base.bin \
  && printf '%s  %s\n' 60ed5bc3dd14eea856493d334349b405782ddcaf0028d4b5df4088345fba2efe /opt/video/models/ggml-base.bin | sha256sum -c - \
  && rm /opt/video/models/ggml-tiny.bin

FROM node:22-alpine AS dependencies
WORKDIR /workspace

COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/package.json
COPY apps/web/package.json apps/web/package.json
COPY apps/worker/package.json apps/worker/package.json
COPY packages/contracts/package.json packages/contracts/package.json
COPY packages/ai/package.json packages/ai/package.json
COPY packages/video/package.json packages/video/package.json
RUN npm ci

FROM dependencies AS builder
COPY . .
ARG NEXT_PUBLIC_API_URL=http://localhost:3001/v1
ENV NEXT_PUBLIC_API_URL=$NEXT_PUBLIC_API_URL
RUN npm run build

FROM node:22-alpine AS runtime-base
WORKDIR /workspace
ENV NODE_ENV=production

COPY --from=builder /workspace/package.json /workspace/package-lock.json ./
COPY --from=builder /workspace/node_modules ./node_modules
COPY --from=builder /workspace/apps ./apps
COPY --from=builder /workspace/packages ./packages
COPY --from=builder /workspace/scripts ./scripts
COPY --from=builder /workspace/database ./database
COPY --from=builder /workspace/docs/database ./docs/database

RUN mkdir -p /workspace/video-media \
  && addgroup -S creatorpulse && adduser -S creatorpulse -G creatorpulse \
  && chown -R creatorpulse:creatorpulse /workspace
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
