// The private mail server's block of deploy/selfhost/config.capnp for the tests. The functions that turn it on and
// fill it in are the image's own (deploy/selfhost/start/network.mjs); the one here is for tests alone.
import { replacedOnce } from "../deploy/selfhost/start/network.mjs";

export { withAddress, withBlock, withCertificate, withoutCertificate } from "../deploy/selfhost/start/network.mjs";

const BINDINGS = /^([ \t]*)bindings = \[(\r?\n)/gm;

/** The configuration with one more binding, as capnp text. */
export const withBinding = (text, binding) => replacedOnce(text, BINDINGS, "the list of bindings", (line, indent, end) => `${line}${indent}  ${binding},${end}`);
