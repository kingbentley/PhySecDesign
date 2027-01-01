# The application image's configuration (story 2.21, D-3): config.capnp's services on the one socket that the
# start script names, a Unix socket that the bundled web server shares. There the scheme of a request's address
# follows the X-Forwarded-Proto header (`forwardedProtoHeader`). config.capnp itself does not: started by hand
# on a network port it would otherwise believe whoever sends the header.
using Workerd = import "/workerd/workerd.capnp";
using Base = import "config.capnp";

const config :Workerd.Config = (
  services = Base.services,
  sockets = [
    (name = "http", address = "unix:/run/site-studio/app.sock", http = (forwardedProtoHeader = "X-Forwarded-Proto"), service = "main"),
  ],
);
