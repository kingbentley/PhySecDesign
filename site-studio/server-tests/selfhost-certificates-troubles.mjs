// The part of `npm run smoke:selfhost-certificates` for what goes wrong (story 2.21, D-2, 16 and 22 to 25): a
// rehearsal authority that accepts while the real one refuses, a volume that fills and is freed, one that takes
// nothing, a damaged certificate, and the e-mail address in the log. Everything runs on a network of Docker's own
// that leads nowhere (`--internal`): two private authorities, and web servers that they reach by their names. No
// public authority can be asked; their names are pointed at each web server itself as well.
//
// It runs beside the main part, and touches nothing of it.

export async function checkTroubles(kit) {
  const { RUN, TAG, docker, logs, inspect, check, passed, until, sleep, onVolume, containers, volumes, WEB, CA_IMAGE, NOWHERE, PUBLIC_AUTHORITIES } = kit;
  const network = `${RUN}-inside`;
  kit.networks.add(network);
  docker(["network", "create", "--internal", network]);
  check(JSON.parse(docker(["network", "inspect", network]).stdout)[0].Internal === true, "The network for the troubles leads somewhere, so nothing is started on it.");

  const volume = (label) => {
    const name = `${RUN}-t-${label}`;
    volumes.add(name);
    docker(["volume", "create", name]);
    return name;
  };
  const remove = (name) => {
    docker(["rm", "--force", name], { mayFail: true });
    containers.delete(name);
  };

  /** A private authority on the inside network, at `https://<label>.<run>.test:9000`. */
  function authority(label) {
    const host = `${label}.${TAG}.test`;
    const store = volume(`ca-${label}`);
    const name = `${RUN}-t-ca-${label}`;
    docker(["run", "--rm", "--network", "none", "--volume", `${store}:/home/step`, "--entrypoint", "sh", CA_IMAGE, "-c",
      `umask 077 && head -c 24 /dev/urandom | base64 > /home/step/password && step ca init --name "Test authority ${label}" --dns ${host} --address :9000 --provisioner admin --password-file /home/step/password --acme > /dev/null 2>&1`]);
    return {
      directory: `https://${host}:9000/acme/acme/directory`,
      root: docker(["run", "--rm", "--network", "none", "--volume", `${store}:/home/step`, "--entrypoint", "cat", CA_IMAGE, "/home/step/certs/root_ca.crt"]).stdout,
      /** Starts it anew; `allow` names the only names it certifies. */
      async start(allow = null) {
        remove(name);
        onVolume(store, `const file = "/v/config/ca.json"; const config = JSON.parse(fs.readFileSync(file, "utf8"));
          const acme = config.authority.provisioners.find((p) => p.type === "ACME");
          acme.claims = { ...acme.claims, defaultTLSCertDuration: "12h", maxTLSCertDuration: "24h" };
          if (input) config.authority.policy = { x509: { allow: { dns: input } } }; else delete config.authority.policy;
          fs.writeFileSync(file, JSON.stringify(config));`, allow);
        containers.add(name);
        docker(["run", "--detach", "--name", name, "--network", network, "--network-alias", host, "--dns", NOWHERE, "--volume", `${store}:/home/step`, "--entrypoint", "step-ca", CA_IMAGE,
          "/home/step/config/ca.json", "--password-file", "/home/step/password", "--insecure", "--acme-tls-port", "8443", "--acme-http-port", "8080"]);
        await until(`the authority ${label}'s start`, () => logs(name).includes("Serving HTTPS"), 30, () => logs(name));
      },
    };
  }

  const real = authority("real");
  const rehearsal = authority("rehearsal");
  const NOTHING = ["nothing.example.test"];
  await real.start(NOTHING);
  await rehearsal.start();
  const roots = volume("roots");
  onVolume(roots, `fs.writeFileSync("/v/acme-authority.pem", input); fs.chmodSync("/v", 0o755);`, real.root + rehearsal.root);

  /** The web server's container for `host`, with `kept` as its arguments for /certificates-kept. */
  function web(label, host, kept, { env = {}, more = [] } = {}) {
    const name = `${RUN}-t-web-${label}`;
    containers.add(name);
    const settings = { SITE_HOST: host, ACME_DIRECTORY: real.directory, RENEW_INTERVAL: "5s", ...env };
    docker(["run", "--detach", "--name", name, "--init", "--network", network, "--network-alias", host, "--dns", NOWHERE,
      ...PUBLIC_AUTHORITIES.flatMap((one) => ["--add-host", `${one}:127.0.0.1`]),
      "--read-only", "--cap-drop", "ALL", "--security-opt", "no-new-privileges:true", "--tmpfs", "/tmp",
      ...kept, "--volume", `${roots}:/authorities:ro`, ...Object.entries(settings).flatMap(([key, value]) => ["--env", `${key}=${value}`]), ...more, WEB]);
    return name;
  }
  const keptOn = (store, mode = "") => ["--volume", `${store}:/certificates-kept${mode}`];
  /** The serial of the certificate that the web server shows for `host`, or "none". */
  const shown = (name, host) =>
    docker(["exec", name, "node", "-e", `const s = require("tls").connect({ host: "127.0.0.1", port: 8443, servername: ${JSON.stringify(host)}, rejectUnauthorized: false }, () => { process.stdout.write(s.getPeerX509Certificate()?.serialNumber ?? "none"); s.end(); }); s.on("error", () => process.stdout.write("none"));`], { mayFail: true }).stdout || "none";
  const obtained = (name, host, seconds) => until(`a certificate for ${host}`, () => shown(name, host) !== "none" && shown(name, host), seconds, () => logs(name));
  const said = (name, text, seconds) => until(`"${text}" from ${name}`, () => logs(name).includes(text), seconds, () => logs(name));

  // The rehearsal. As Caddy takes it where `test_dir` is another authority: a try is refused, the next one passes
  // at the rehearsal, the real one refuses again, and nothing asks any more. As the start writes it: asked on.
  const apart = `apart.${TAG}.test`;
  const hand = volume("hand");
  onVolume(hand, `fs.writeFileSync("/v/Caddyfile", input); fs.chmodSync("/v", 0o755);`,
    `{\n\tadmin off\n\tpersist_config off\n\tstorage file_system /tmp/s\n\tauto_https disable_redirects\n\thttp_port 8080\n\thttps_port 8443\n}\nhttps://${apart} {\n\ttls {\n\t\tissuer acme {\n\t\t\tdir ${real.directory}\n\t\t\ttest_dir ${rehearsal.directory}\n\t\t\ttrusted_roots /authorities/acme-authority.pem\n\t\t}\n\t}\n\trespond "ok"\n}\n`);
  // Caddy alone, in place of the start, with settings written by hand.
  const split = `${RUN}-t-web-split`;
  containers.add(split);
  docker(["run", "--detach", "--name", split, "--init", "--network", network, "--network-alias", apart, "--dns", NOWHERE, ...PUBLIC_AUTHORITIES.flatMap((one) => ["--add-host", `${one}:127.0.0.1`]),
    "--read-only", "--cap-drop", "ALL", "--tmpfs", "/tmp", "--volume", `${roots}:/authorities:ro`, "--volume", `${hand}:/hand:ro`, "--env", "XDG_DATA_HOME=/tmp/d", "--env", "XDG_CONFIG_HOME=/tmp/c",
    "--entrypoint", "caddy", WEB, "run", "--config", "/hand/Caddyfile", "--adapter", "caddyfile"]);

  const same = `same.${TAG}.test`;
  const EMAIL = `operator-${TAG}@example.test`;
  const sameStore = volume("same");
  const sameWeb = web("same", same, keptOn(sameStore), { env: { ACME_EMAIL: EMAIL } });

  // A volume that fills while there is no certificate.
  const full = `full.${TAG}.test`;
  const fullWeb = web("full", full, ["--tmpfs", "/certificates-kept:uid=65532,gid=65532,mode=0700,size=3m"]);
  const inFull = (script) => docker(["exec", fullWeb, "node", "-e", script]);
  await until("the first try for the volume that will fill", () => logs(fullWeb).includes("could not get certificate from issuer"), 30, () => logs(fullWeb));
  inFull(`const fs = require("fs"); const file = fs.openSync("/certificates-kept/filler", "w"); const block = Buffer.alloc(4096); try { for (;;) fs.writeSync(file, block); } catch (error) { if (error.code !== "ENOSPC") throw error; }`);
  await said(fullWeb, "cannot be written (ENOSPC), so a certificate could not be kept", 60);
  check(!logs(fullWeb).includes("reloading config"), "The web server asked anew while the volume was full.");
  inFull(`require("fs").unlinkSync("/certificates-kept/filler")`);
  await said(fullWeb, "successfully reloaded config from file", 60);
  await until("a new order after the volume was freed", () => logs(fullWeb).split("reloading config")[1]?.includes("could not get certificate from issuer"), 30, () => logs(fullWeb));
  passed("a volume that fills is named as the cause, and once it is freed the authority is asked at once");

  // Both have tried a second time, a minute after the first, while the real authority refuses.
  await until("the end of the asking with two authorities", () => logs(split).includes('"job failed"'), 150, () => logs(split));
  await until("the second try with one authority", () => logs(sameWeb).split("could not get certificate from issuer").length > 2, 90, () => logs(sameWeb));
  check(!logs(sameWeb).includes('"job failed"') && !logs(sameWeb).includes(rehearsal.directory), "With the settings of the start, the rehearsal authority was asked or the asking ended.");
  await real.start();
  const serial = await obtained(sameWeb, same, 240);
  await obtained(fullWeb, full, 240);
  check(shown(split, apart) === "none", "With two authorities a certificate came after all: this version of Caddy goes on asking, and D-2, 16 is to be looked at again.");
  passed("with a rehearsal authority of its own Caddy ends the asking; with the start's settings it asks on, and the certificate comes");

  // A folder of another user, as a restore of a part leaves it: refused before anything is asked.
  const restored = `restored.${TAG}.test`;
  const restoredStore = volume("restored");
  onVolume(restoredStore, `fs.chownSync("/v", 65532, 65532); fs.chmodSync("/v", 0o700); fs.mkdirSync("/v/certificates", 0o755);`);
  const restoredWeb = web("restored", restored, keptOn(restoredStore));
  await until("the refusal of a folder of another user", () => inspect(restoredWeb).State.Status === "exited", 60, () => logs(restoredWeb));
  check(logs(restoredWeb).includes("cannot be written (EACCES, certificates/)") && !logs(restoredWeb).includes('"logger"'), `With certificates/ of another user: ${logs(restoredWeb)}`);
  remove(restoredWeb);
  passed("a folder of the volume that another user owns ends the start with its name, and nothing is asked");

  // ACME_EMAIL is not in the log, also once the setting is gone and the account is still used.
  await said(sameWeb, "is in use: serial", 20);
  const accounts = () => onVolume(sameStore, `process.stdout.write(fs.readdirSync("/v/acme", { recursive: true }).join("\\n"));`);
  check(accounts().includes(EMAIL), "The authority's account does not hold the address, so the search of the log proves nothing.");
  check(logs(sameWeb).includes("account"), "No line of the account is in the log, so the search proves nothing.");
  check(!logs(sameWeb).includes(EMAIL.split("@")[0]), "ACME_EMAIL, or its part before the @, stands in the web server's log.");
  remove(sameWeb);
  const moved = `moved.${TAG}.test`;
  const movedWeb = web("moved", moved, keptOn(sameStore));
  await obtained(movedWeb, moved, 90);
  check(!logs(movedWeb).includes(EMAIL.split("@")[0]), "With ACME_EMAIL removed, the address stands in the web server's log.");
  remove(movedWeb);
  passed("ACME_EMAIL is in the account and in no line of the log, also after the setting is removed");

  // A volume that takes nothing, with a good certificate in it: served, with the line.
  const closed = web("closed", same, keptOn(sameStore, ":ro"));
  await said(closed, `cannot be written (EROFS). The certificate kept for ${same} is served; it is valid until`, 30);
  check((await obtained(closed, same, 20)) === serial, "With the volume read-only, another certificate is shown than the kept one.");
  await sleep(12_000);
  check(shown(closed, same) === serial && inspect(closed).RestartCount === 0, "With the volume read-only, the kept certificate did not go on being served.");
  remove(closed);
  const empty = web("closed-empty", same, keptOn(volume("empty"), ":ro"));
  await until("the refusal", () => inspect(empty).State.Status === "exited", 30, () => logs(empty));
  check(/holds no certificate that can still be served/.test(logs(empty)) && !logs(empty).includes('"logger"'), `With nothing kept and the volume read-only: ${logs(empty)}`);
  remove(empty);
  passed("a volume that takes nothing: a good certificate is served with a line, and with none the start ends");

  // A damaged certificate is moved aside, whole, and a new one is asked for.
  const certificate = onVolume(sameStore, `const found = fs.readdirSync("/v/certificates", { recursive: true }).find((file) => file.endsWith(input)); fs.truncateSync("/v/certificates/" + found, 300); process.stdout.write(found);`, `${same}.crt`);
  const mended = web("damaged", same, keptOn(sameStore));
  await said(mended, `The certificate kept for ${same} was damaged`, 30);
  const fresh = await obtained(mended, same, 90);
  check(fresh !== serial, "The damaged certificate is shown.");
  const aside = onVolume(sameStore, `const folder = fs.readdirSync("/v/set-aside"); process.stdout.write(folder.length + " " + fs.readdirSync("/v/set-aside/" + folder[0]).sort().join() + " " + fs.statSync("/v/set-aside/" + folder[0] + "/" + input).size + " " + fs.existsSync("/v/certificates/" + input));`, `${same}.crt`);
  check(certificate.endsWith(`${same}.crt`) && aside.startsWith(`1 ${same}.crt,${same}.json,${same}.key 300 `), `Set aside: ${aside}.`);
  remove(mended);
  passed("a damaged certificate is moved aside and kept, and a new one comes; the account stays");
}
