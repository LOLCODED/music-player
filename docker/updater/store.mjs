import { execFile } from "node:child_process";
import { mkdir, readFile, readdir, readlink, rename, rm, stat, symlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";
import { isNewer, isVersion } from "./versions.mjs";

const run = promisify(execFile);
const EMPTY = { active: null, previous: null, failed: null };

export async function readVersion(directory) {
  try {
    const { version } = JSON.parse(await readFile(path.join(directory, "version.json"), "utf8"));
    await stat(path.join(directory, "index.html"));
    return isVersion(version) ? version : null;
  } catch {
    return null;
  }
}

export function createStore(dataDirectory, imageDirectory) {
  const link = path.join(dataDirectory, "current");
  const stateFile = path.join(dataDirectory, "state.json");
  const versions = path.join(dataDirectory, "versions");
  const directoryOf = (version) => (version ? path.join(versions, version) : imageDirectory);

  async function readState() {
    try {
      return { ...EMPTY, ...JSON.parse(await readFile(stateFile, "utf8")) };
    } catch {
      return EMPTY;
    }
  }

  async function writeState(state) {
    await writeFile(`${stateFile}.new`, JSON.stringify(state));
    await rename(`${stateFile}.new`, stateFile);
  }

  async function serve(version) {
    const target = directoryOf(version);
    if ((await readlink(link).catch(() => null)) === target) return;
    await rm(`${link}.new`, { force: true });
    await symlink(target, `${link}.new`);
    await rename(`${link}.new`, link);
  }

  async function prune(keep) {
    const stored = await readdir(versions).catch(() => []);
    await Promise.all(
      stored.filter((name) => !keep.includes(name)).map((name) => rm(path.join(versions, name), { recursive: true, force: true }))
    );
  }

  // A newer image wins over an update downloaded before it.
  async function start() {
    await mkdir(versions, { recursive: true });
    const state = await readState();
    const image = await readVersion(imageDirectory);
    const usable = async (version) =>
      version && isNewer(version, image) && (await readVersion(directoryOf(version))) === version ? version : null;
    const next = {
      active: await usable(state.active),
      previous: await usable(state.previous),
      failed: isNewer(state.failed, image) ? state.failed : null,
    };
    await writeState(next);
    await serve(next.active);
    await prune([next.active, next.previous]);
  }

  async function unpack(version, bundle) {
    const staging = path.join(dataDirectory, "staging");
    await rm(staging, { recursive: true, force: true });
    await mkdir(staging, { recursive: true });
    await writeFile(path.join(dataDirectory, "bundle.zip"), bundle);
    try {
      await run("unzip", ["-q", "-o", path.join(dataDirectory, "bundle.zip"), "-d", staging]);
      if ((await readVersion(staging)) !== version) throw new Error("The download does not hold the version it promised.");
      await rm(directoryOf(version), { recursive: true, force: true });
      await rename(staging, directoryOf(version));
    } finally {
      await rm(path.join(dataDirectory, "bundle.zip"), { force: true });
      await rm(staging, { recursive: true, force: true });
    }
  }

  async function activate(version) {
    const { active } = await readState();
    await writeState({ active: version, previous: active, failed: null });
    await serve(version);
    await prune([version, active]);
  }

  async function goBack() {
    const { active, previous } = await readState();
    if (!active) throw new Error("There is no earlier version to go back to.");
    await writeState({ active: previous, previous: null, failed: active });
    await serve(previous);
  }

  async function describe() {
    const { active, previous, failed } = await readState();
    return {
      current: await readVersion(directoryOf(active)),
      previous: active ? await readVersion(directoryOf(previous)) : null,
      failed,
    };
  }

  return { start, unpack, activate, goBack, describe };
}
