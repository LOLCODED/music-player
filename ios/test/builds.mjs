import { execFileSync } from "node:child_process";
import { generateKeyPairSync } from "node:crypto";
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";

const sh = (command, args, options = {}) => execFileSync(command, args, { stdio: "inherit", ...options });
const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
const signingKey = privateKey.export({ type: "pkcs8", format: "pem" });

export const setVersion = (version) => sh("npm", ["pkg", "set", `version=${version}`]);

export function useTestKey() {
  writeFileSync("update-key.pub.pem", publicKey.export({ type: "spki", format: "pem" }));
}

export function buildWeb(version, { broken = false } = {}) {
  setVersion(version);
  const main = readFileSync("src/main.tsx");
  if (broken) writeFileSync("src/main.tsx", 'throw new Error("broken on purpose");\n');
  sh("npx", ["vite", "build", "--logLevel", "warn"], { env: { ...process.env, UPDATE_FEED_URL: "http://127.0.0.1:8410" } });
  writeFileSync("src/main.tsx", main);
  cpSync("ios/test/agent.js", "dist/agent.js");
  writeFileSync("dist/index.html", readFileSync("dist/index.html", "utf8").replace("<head>", '<head><script src="/agent.js"></script>'));
}

export function buildRelease(version, options) {
  buildWeb(version, options);
  sh("node", ["scripts/build-update.mjs", path.resolve("ios/test/out/releases", version)], {
    env: { ...process.env, UPDATE_SIGNING_KEY: signingKey, RELEASE_NOTES: `- Test release ${version}` },
  });
}

export function publish(feedDirectory, version, change = () => {}) {
  rmSync(feedDirectory, { recursive: true, force: true });
  mkdirSync(feedDirectory, { recursive: true });
  if (!version) return;
  cpSync(path.resolve("ios/test/out/releases", version), feedDirectory, { recursive: true });
  const manifest = path.join(feedDirectory, "cascade-update.json");
  const release = JSON.parse(readFileSync(manifest, "utf8"));
  change(release, path.join(feedDirectory, release.bundle));
  writeFileSync(manifest, JSON.stringify(release));
}
