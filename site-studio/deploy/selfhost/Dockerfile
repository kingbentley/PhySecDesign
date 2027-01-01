# The self-hosted images of Site Survey Design (story 2.21, decisions D-7): `app`, the application, and `web`,
# the bundled web server. docker-compose.yml beside this file builds and runs both. By hand, from the
# repository root:
#   docker build -f site-studio/deploy/selfhost/Dockerfile --target app -t site-survey-app .
# What the build may take in is listed in Dockerfile.dockerignore beside this file.
#
# To pack a finished bundle in place of building one here (a release, or a machine that cannot reach npm):
#   docker build ... --build-context bundle=<folder> .
# where <folder> holds bin/workerd (the Linux binary for the image's platform, at the version of
# package-lock.json), dist/client and dist/worker/index.js.
#
# No package is installed from the base's distribution. Base images are pinned by version and by the digest of
# the list for all platforms: caddy 2.11.9, node 24.24.0.
FROM caddy:2.11.9@sha256:ba5419d52b77fc3e52d78418342ed27f009d9d36dbae790d12a5dfbbde1b4ab7 AS caddy

FROM node:24.24.0-trixie-slim@sha256:fc3d17e5f2086c620cceb5410af6a7b1e44e6e3079865fbd991101784c896fe6 AS build
WORKDIR /src
COPY site-studio/package.json site-studio/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY site-studio/ ./
RUN npm run build \
 && mkdir -p /out/bin /out/dist/worker \
 && cp "$(node -p "require('workerd').default")" /out/bin/workerd \
 && cp -r dist/client /out/dist/client \
 && cp dist/worker/index.js /out/dist/worker/index.js

# The stage that `--build-context bundle=<folder>` replaces.
FROM scratch AS bundle
COPY --from=build /out/ /

FROM node:24.24.0-trixie-slim@sha256:fc3d17e5f2086c620cceb5410af6a7b1e44e6e3079865fbd991101784c896fe6 AS app
# The runtime does not start without the usual certificate authorities.
COPY --from=caddy /etc/ssl/certs/ca-certificates.crt /etc/ssl/certs/ca-certificates.crt
COPY --from=bundle --chmod=0755 /bin/workerd /app/bin/workerd
COPY --from=bundle --chmod=0755 /dist/client /app/dist/client
COPY --from=bundle --chmod=0755 /dist/worker/index.js /app/dist/worker/index.js
COPY --chmod=0755 site-studio/deploy/bundle-check.mjs site-studio/deploy/deployment-key.mjs site-studio/deploy/setup-code.mjs /app/deploy/
COPY --chmod=0755 site-studio/deploy/selfhost/config.capnp site-studio/deploy/selfhost/image.capnp site-studio/deploy/selfhost/start.mjs site-studio/deploy/selfhost/health.mjs site-studio/deploy/selfhost/check-bundle.mjs /app/deploy/selfhost/
COPY --chmod=0755 site-studio/deploy/selfhost/start/*.mjs /app/deploy/selfhost/start/
# The licences of what this image adds to its base (E21-REQ-57; THIRD_PARTY_NOTICES.md).
COPY --chmod=0755 LICENSE THIRD_PARTY_NOTICES.md site-studio/deploy/selfhost/licenses/workerd.txt site-studio/deploy/selfhost/licenses/app-packages.txt /app/licenses/
# A new named volume takes its owner and mode from these folders.
RUN node /app/deploy/selfhost/check-bundle.mjs \
 && mkdir -p /var/lib/site-studio /run/site-studio \
 && chown 65532:65532 /var/lib/site-studio /run/site-studio \
 && chmod 0700 /var/lib/site-studio /run/site-studio
WORKDIR /app
# Not root, and a number no person's account has: a user of the server with the same number as this one reads the
# container's environment and volumes without any right to use Docker (1000, the image's `node`, is the first
# account of most Linux servers).
USER 65532:65532
HEALTHCHECK --interval=5s --timeout=10s --start-period=150s CMD ["node", "/app/deploy/selfhost/health.mjs"]
ENTRYPOINT ["node", "/app/deploy/selfhost/start.mjs"]

# The bundled web server (D-7, 1): Caddy with our settings and its start script. An operator with a proxy of
# their own leaves it out (story 2.22).
FROM node:24.24.0-trixie-slim@sha256:fc3d17e5f2086c620cceb5410af6a7b1e44e6e3079865fbd991101784c896fe6 AS web
COPY --from=caddy /usr/bin/caddy /usr/bin/caddy
# The list of certificate authorities that the official image ships; the base holds none. Caddy has one built in
# as well (golang.org/x/crypto/x509roots/fallback), which this one takes the place of.
COPY --from=caddy /etc/ssl/certs/ca-certificates.crt /etc/ssl/certs/ca-certificates.crt
COPY --chmod=0755 LICENSE THIRD_PARTY_NOTICES.md site-studio/deploy/selfhost/licenses/caddy.txt /app/licenses/
COPY --chmod=0755 site-studio/deploy/selfhost/Caddyfile site-studio/deploy/selfhost/start-web.mjs site-studio/deploy/selfhost/health-web.mjs /app/deploy/selfhost/
COPY --chmod=0755 site-studio/deploy/selfhost/web/*.mjs /app/deploy/selfhost/web/
COPY --chmod=0755 site-studio/deploy/selfhost/start/host.mjs /app/deploy/selfhost/start/
# The socket volume takes its owner and mode from this folder, whichever container mounts it first, and the
# volume certificates-kept from the other.
RUN mkdir -p /run/site-studio /certificates-kept && chown 65532:65532 /run/site-studio /certificates-kept && chmod 0700 /run/site-studio /certificates-kept
WORKDIR /app
USER 65532:65532
HEALTHCHECK --interval=5s --timeout=10s --start-period=30s CMD ["node", "/app/deploy/selfhost/health-web.mjs"]
ENTRYPOINT ["node", "/app/deploy/selfhost/start-web.mjs"]
