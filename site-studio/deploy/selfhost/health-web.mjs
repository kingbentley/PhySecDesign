// The web server's health (story 2.21, D-7, 7): healthy while it answers on the port it keeps for this, inside the container alone.
import { get } from "node:http";

const asked = get({ host: "127.0.0.1", port: 8081, path: "/", timeout: 5000 }, (response) => {
  response.resume();
  process.exit(0);
});
asked.on("timeout", () => asked.destroy(new Error("timeout")));
asked.on("error", () => process.exit(1));
