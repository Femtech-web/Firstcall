// Examiner's ML-DSA-65 helper (FIPS 204, @noble/post-quantum, empty context).
// usage: node pqsign.mjs pk <seedHex>          -> public key hex
//        node pqsign.mjs sign <seedHex> <msgHex> -> signature hex
import { ml_dsa65 } from "@noble/post-quantum/ml-dsa.js";
const hex = (b) => "0x" + Buffer.from(b).toString("hex");
const bytes = (h) => Uint8Array.from(Buffer.from(h.replace(/^0x/, ""), "hex"));
const [cmd, seed, msg] = process.argv.slice(2);
const { publicKey, secretKey } = ml_dsa65.keygen(bytes(seed));
if (cmd === "pk") process.stdout.write(hex(publicKey));
else if (cmd === "sign") process.stdout.write(hex(ml_dsa65.sign(bytes(msg), secretKey)));
else throw new Error("bad command");
