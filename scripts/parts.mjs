import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const partsFile = path.join(root, "parts.json");
const projectFile = path.join(root, "ios/App/App.xcodeproj/project.pbxproj");
const RELEASE_NUMBERS = /(MARKETING_VERSION|CURRENT_PROJECT_VERSION) = [^;]+;/g;
const BUILD_OUTPUT = new Set(["public", "capacitor.config.json", "config.xml"]);

const SOURCES = {
  ios: ["ios/App/App", "ios/App/App.xcodeproj/project.pbxproj", "ios/App/CapApp-SPM/Package.swift", "capacitor.config.ts", "update-key.pub.pem"],
  container: ["Dockerfile", "nginx.conf", "docker", "update-key.pub.pem"],
};

const read = (file) => readFileSync(path.join(root, file), "utf8");

function listFiles(entry) {
  const absolute = path.join(root, entry);
  if (!existsSync(absolute)) return [];
  const children = readdirSync(absolute, { withFileTypes: true, recursive: false });
  return children
    .filter((child) => !BUILD_OUTPUT.has(child.name) && !child.name.includes(".test.") && child.name !== ".DS_Store")
    .flatMap((child) => {
      const name = path.posix.join(entry, child.name);
      return child.isDirectory() ? listFiles(name) : [name];
    });
}

function expand(entry) {
  if (path.extname(entry) || entry === "Dockerfile") return existsSync(path.join(root, entry)) ? [entry] : [];
  return listFiles(entry);
}

function nativePackages() {
  const { packages } = JSON.parse(read("package-lock.json"));
  return Object.entries(packages)
    .filter(([name]) => /^node_modules\/(@capacitor|@capawesome)\/(?!cli$)/.test(name))
    .map(([name, { version }]) => `${name}@${version}`);
}

export function fingerprint(part) {
  const hash = createHash("sha256");
  for (const file of SOURCES[part].flatMap(expand).sort()) {
    const content = readFileSync(path.join(root, file));
    hash.update(`${file}\n`).update(file.endsWith(".pbxproj") ? content.toString().replace(RELEASE_NUMBERS, "") : content);
  }
  if (part === "ios") hash.update(nativePackages().join("\n"));
  return hash.digest("hex").slice(0, 16);
}

export const readParts = () => JSON.parse(readFileSync(partsFile, "utf8"));

function writeXcodeNumbers(parts) {
  const { version } = JSON.parse(read("package.json"));
  const project = readFileSync(projectFile, "utf8")
    .replace(/MARKETING_VERSION = [^;]+;/g, `MARKETING_VERSION = ${version};`)
    .replace(/CURRENT_PROJECT_VERSION = [^;]+;/g, `CURRENT_PROJECT_VERSION = ${parts.ios.version};`);
  writeFileSync(projectFile, project);
}

function sync() {
  const parts = readParts();
  for (const part of Object.keys(SOURCES)) {
    const current = fingerprint(part);
    if (parts[part].fingerprint === current) continue;
    parts[part] = { version: parts[part].version + 1, fingerprint: current };
    console.log(`${part} part is now ${parts[part].version}`);
  }
  writeFileSync(partsFile, `${JSON.stringify(parts, null, 2)}\n`);
  writeXcodeNumbers(parts);
}

function check() {
  const parts = readParts();
  const stale = Object.keys(SOURCES).filter((part) => parts[part].fingerprint !== fingerprint(part));
  const { version } = JSON.parse(read("package.json"));
  const project = readFileSync(projectFile, "utf8");
  const xcodeMatches = project.includes(`MARKETING_VERSION = ${version};`) && project.includes(`CURRENT_PROJECT_VERSION = ${parts.ios.version};`);
  if (!stale.length && xcodeMatches) return;
  console.error(`${stale.length ? `The ${stale.join(" and ")} part changed` : "The Xcode version numbers are out of date"}. Run "npm run parts" and commit the result.`);
  process.exitCode = 1;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (process.argv[2] === "check") check();
  else sync();
}
