import { createPrivateKey, createPublicKey, sign, verify } from "node:crypto";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { readParts } from "./parts.mjs";
import { zipDirectory } from "./zip.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (file) => readFileSync(path.join(root, file), "utf8");

export function notesFrom(body) {
  return body
    .split(/\r?\n/)
    .map((line) => /^\s*[-*]\s+(.+)$/.exec(line)?.[1].replace(/[*`]/g, "").trim())
    .filter(Boolean)
    .slice(0, 12);
}

function signingKey() {
  const pem = process.env.UPDATE_SIGNING_KEY;
  if (!pem) throw new Error("UPDATE_SIGNING_KEY is missing: add the private key as a repository secret.");
  return createPrivateKey(pem);
}

function signBundle(bundle) {
  const signature = sign("RSA-SHA256", bundle, signingKey());
  if (!verify("RSA-SHA256", bundle, createPublicKey(read("update-key.pub.pem")), signature)) {
    throw new Error("UPDATE_SIGNING_KEY does not belong to update-key.pub.pem.");
  }
  return signature.toString("base64");
}

function buildUpdate(output) {
  const { version } = JSON.parse(read("package.json"));
  const built = JSON.parse(read("dist/version.json"));
  if (built.version !== version) throw new Error(`dist holds ${built.version}, not ${version}. Run "npm run build".`);
  rmSync(output, { recursive: true, force: true });
  mkdirSync(output, { recursive: true });
  const parts = readParts();
  const name = `cascade-web-${version}.zip`;
  const bundle = zipDirectory(path.join(root, "dist"));
  writeFileSync(path.join(output, name), bundle);
  const release = {
    version,
    bundle: name,
    size: bundle.length,
    signature: signBundle(bundle),
    ios: parts.ios.version,
    container: parts.container.version,
    notes: notesFrom(process.env.RELEASE_NOTES ?? ""),
  };
  writeFileSync(path.join(output, "cascade-update.json"), `${JSON.stringify(release, null, 2)}\n`);
  console.log(`${name}: ${bundle.length} bytes, ios part ${release.ios}, container part ${release.container}`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) buildUpdate(path.resolve(process.argv[2] ?? path.join(root, "release")));
