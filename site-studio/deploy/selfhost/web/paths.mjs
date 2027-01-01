// Where things are inside the web server's image (deploy/selfhost/Dockerfile).
export const WEB_PATHS = Object.freeze({
  caddy: "/usr/bin/caddy",
  caddyfile: "/app/deploy/selfhost/Caddyfile",
  /** The operator's folder, mounted read-only. */
  certificates: "/certificates",
  /** The operator's folder with the root of a private authority, mounted read-only. */
  authorities: "/authorities",
  /** The volume certificates-kept: certificates, their keys and the authority's account. */
  kept: "/certificates-kept",
  /** In memory: the settings file that Caddy imports, its own folders, and a copy of a pair while it is checked. */
  work: "/tmp/site-studio-web",
  /** The application's socket, on the volume both containers mount. */
  socket: "/run/site-studio/app.sock",
  /** The loopback port on which Caddy asks for the operator's certificate. */
  pairPort: 8082,
});
