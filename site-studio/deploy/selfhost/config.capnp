# Site Survey Design self-hosted (AD-1, AD-16): the same Worker bundle that runs on Cloudflare, served
# by workerd, Cloudflare's open-source runtime, with Durable Object storage on local disk.
#
# Build first (`npm run build`), then from site-studio/:
#   npx workerd serve deploy/selfhost/config.capnp \
#     --directory-path do-storage=/var/lib/site-studio/do \
#     --directory-path assets=dist/client \
#     --socket-addr http=127.0.0.1:8787
# Set the DEPLOYMENT_KEY environment variable first (32 random bytes, base64url); without it
# two-step verification and email are unavailable. To create the first administrator, set SETUP_CODE too
# (at least 20 letters and digits).
# The --directory-path and --socket-addr flags override the defaults below. Disk paths are resolved
# from the working directory (run from site-studio/); `embed` paths from this file's folder. HTTPS is provided in
# front of workerd by the Docker set-up (story 2.21). Allowed platform features only: no D1,
# Workflows, Queues, cron triggers or KV (server-tests/host-config.test.ts checks).
using Workerd = import "/workerd/workerd.capnp";

const config :Workerd.Config = (
  services = .services,
  sockets = [
    (name = "http", address = "127.0.0.1:8787", http = (), service = "main"),
  ],
);

# In a list of their own, so that image.capnp beside this file serves the same ones on the image's socket.
const services :List(Workerd.Service) = [
  (name = "main", worker = .siteStudio),
  (name = "do-storage", disk = (path = "data/do", writable = true)),
  (name = "assets", disk = (path = "dist/client", writable = false)),
  # A private mail server (story 1.18, D-16; README.md, "Email through your own mail server"). As
  # delivered, this server reaches public addresses only and trusts only the usual certificate
  # authorities. To let it use one mail server on your private network:
  # 1. Remove the "# " in front of every line between the markers, here and in part 2 below.
  # 2. Put the number your mail server's name leads to on this machine in place of 10.1.2.3. Keep /32
  #    for an IPv4 address, and write /128 for an IPv6 one: either allows that one address only.
  # 3. Put the file of your own authority's certificate (PEM) in place of mail-authority.pem; its path
  #    starts from this file's folder. If a usual authority issued the mail server's certificate,
  #    delete that line. Keep the line trustBrowserCas = true: without it no usual authority is trusted.
  # 4. Restart. The setting holds for every outgoing connection, not only for email.
  # >>> private mail server, part 1 of 2
  # (name = "outgoing", network = (
  #   allow = ["public", "10.1.2.3/32"],
  #   tlsOptions = (
  #     trustBrowserCas = true,
  #     trustedCertificates = [embed "mail-authority.pem"],
  #   ),
  # )),
  # <<< private mail server, part 1 of 2
];

const siteStudio :Workerd.Worker = (
  modules = [(name = "index.js", esModule = embed "../../dist/worker/index.js")],
  compatibilityDate = "2026-11-01",
  # Node.js-compatible APIs, for scrypt password hashing (K19); enable_request_signal aborts a
  # request's signal when the client disconnects (D-5 amended). Keep equal to the Cloudflare flags.
  compatibilityFlags = ["nodejs_compat", "enable_request_signal"],
  bindings = [
    (name = "ASSETS", service = "assets"),
    (name = "PROJECT_ROOM", durableObjectNamespace = "ProjectRoom"),
    (name = "INSTALLATION", durableObjectNamespace = "Installation"),
    # The deployment key (story 1.5, D-16): read from the environment variable of the same name,
    # `null` when it is unset, which counts as no key. Never write a key in this file. Story 2.23
    # replaces this binding with the self-hosted key file.
    (name = "DEPLOYMENT_KEY", fromEnvironment = "DEPLOYMENT_KEY"),
    # The set-up code (story 2.21, D-1): read from the environment variable of the same name, `null` when it is
    # unset, which refuses set-up. The image's start script makes a new one for each start while no
    # administrator exists. Run by hand, give a code of your own, and never write a code in this file.
    (name = "SETUP_CODE", fromEnvironment = "SETUP_CODE"),
    # Which kind of host this is (story 1.18, D-15): a plain word, not a secret. Only texts of the
    # Settings page's Email group depend on it.
    (name = "HOST_KIND", text = "selfhost"),
    # The proxies in front of this server (story 1.19, D-11; story 2.21, D-3): addresses, ranges and the
    # word "unix", separated by commas. Only from these is the client's address taken from the X-Forwarded-For
    # header; for every other connection it is the connection's own. Sign-in limits, sessions and Activity use
    # that address. "unix" is a connection over a Unix socket, as the bundled web server of the Docker set-up
    # makes: whoever can open the socket chooses the address it is seen under, so keep the socket to the server
    # and that web server alone. A connection over the network is never taken for one. To list a proxy that
    # connects over the network, add it, for example "unix,10.1.2.3/32" for the one proxy at 10.1.2.3 (/128 for
    # an IPv6 address). Behind a proxy that is not listed, everyone is seen at the proxy's address and shares
    # its sign-in limit. A listed proxy must add the address it sees, without a port, at the end of
    # X-Forwarded-For. Every machine inside a range listed here can choose the address it is seen under, so list
    # proxies only, never a whole private network. Do not delete this line, also when there is no proxy:
    # without it the server believes a CF-Connecting-IP header, which anyone can send.
    (name = "TRUSTED_PROXIES", text = "unix"),
  ],
  # The private mail server's setting, part 2: outgoing connections use the network named above.
  # >>> private mail server, part 2 of 2
  # globalOutbound = "outgoing",
  # <<< private mail server, part 2 of 2
  durableObjectNamespaces = [
    (className = "ProjectRoom", uniqueKey = "site-studio-project-room", enableSql = true),
    (className = "Installation", uniqueKey = "site-studio-installation", enableSql = true),
  ],
  durableObjectStorage = (localDisk = "do-storage"),
);
