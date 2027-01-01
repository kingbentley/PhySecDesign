// How the web server's program gets the operator's certificate (story 2.21, D-2, 4): it asks this process at each
// greeting (`get_certificate http`), over the loopback inside the container, on a path no one else knows. A
// renewed pair is then in use at the next greeting, without Caddy reading its settings again: at that moment it
// closed connections whose request it had not read, so that requests failed.
import { randomBytes } from "node:crypto";
import { createServer } from "node:http";

const CERTIFICATE_BLOCK = /-----BEGIN CERTIFICATE-----[\s\S]*?-----END CERTIFICATE-----/g;
const KEY_BLOCK = /-----BEGIN ((?:[A-Z0-9]+ )*PRIVATE KEY)-----[\s\S]*?-----END \1-----/;

/** The chain of the certificate file and the first key of the key file: nothing else that either holds. */
export function bundle({ certificate, key }) {
  const chain = certificate.bytes.toString("latin1").match(CERTIFICATE_BLOCK);
  return `${chain.join("\n")}\n${KEY_BLOCK.exec(key.bytes.toString("latin1"))[0]}\n`;
}

/** Serves `bundle(current())`. Answers `{ url, close }` once it listens; `port` 0 takes a free one. */
export function servePair({ port, current }) {
  const secret = `/${randomBytes(18).toString("hex")}`;
  const server = createServer((request, response) => {
    if (request.url.split("?")[0] !== secret) {
      response.writeHead(404).end();
      return;
    }
    response.writeHead(200, { "content-type": "application/x-pem-file", "cache-control": "no-store" }).end(bundle(current()));
  });
  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, "127.0.0.1", () =>
      resolve({
        url: `http://127.0.0.1:${server.address().port}${secret}`,
        close() {
          server.close();
          server.closeAllConnections();
        },
      }),
    );
  });
}
