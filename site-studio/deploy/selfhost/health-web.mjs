// The web server's health (story 2.21, D-7, 7): healthy while it answers on the port it keeps for this, inside the
// container alone. With the operator's files it must also answer a greeting over TLS, for which Caddy asks the
// start script for the certificate (web/pair-server.mjs): that process may stand still while Caddy goes on.
import { get } from "node:http";
import { connect } from "node:tls";

const healthy = () => process.exit(0);
const not = () => process.exit(1);

function greet() {
  // Only whether a certificate is shown: nothing is sent, so whether it is trusted is not asked.
  const socket = connect({ host: "127.0.0.1", port: 8443, servername: (process.env.SITE_HOST ?? "").toLowerCase(), rejectUnauthorized: false }, healthy);
  socket.setTimeout(5000, not);
  socket.on("error", not);
}

const asked = get({ host: "127.0.0.1", port: 8081, path: "/", timeout: 5000 }, (response) => {
  response.resume();
  if (process.env.CERTIFICATES === "files") greet();
  else healthy();
});
asked.on("timeout", () => asked.destroy(new Error("timeout")));
asked.on("error", not);
