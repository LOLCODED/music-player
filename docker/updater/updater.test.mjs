// @vitest-environment node
import { createPublicKey, generateKeyPairSync, sign } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, readlinkSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import path from "node:path";
import { zipDirectory } from "../../scripts/zip.mjs";
import { isAdmin } from "./admin.mjs";
import { createStore } from "./store.mjs";
import { createUpdater } from "./updater.mjs";

const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
const publicKey = createPublicKey(privateKey).export({ type: "spki", format: "pem" });

let root, files, web, feedUrl, store;

function site(directory, version) {
  mkdirSync(directory, { recursive: true });
  writeFileSync(path.join(directory, "index.html"), version);
  writeFileSync(path.join(directory, "version.json"), JSON.stringify({ version }));
  return directory;
}

function publish(version, { container = 1, holds = version, key = privateKey } = {}) {
  const bundle = zipDirectory(site(path.join(root, `build-${holds}`), holds));
  files = {
    "/bundle.zip": bundle,
    "/cascade-update.json": JSON.stringify({
      version, container, bundle: "bundle.zip", signature: sign("RSA-SHA256", bundle, key).toString("base64"), notes: [],
    }),
  };
}

const served = () => readFileSync(path.join(root, "data/current/index.html"), "utf8");
const create = (servedVersion = async () => served()) => createUpdater({ store, feedUrl, publicKey, containerPart: 1, servedVersion });

beforeEach(async () => {
  root = mkdtempSync(path.join(tmpdir(), "cascade-"));
  site(path.join(root, "image"), "1.0.0");
  files = {};
  web = createServer((request, response) => {
    const file = files[request.url];
    response.writeHead(file ? 200 : 404).end(file);
  });
  await new Promise((resolve) => web.listen(0, "127.0.0.1", resolve));
  feedUrl = `http://127.0.0.1:${web.address().port}`;
  store = createStore(path.join(root, "data"), path.join(root, "image"));
  await store.start();
});

afterEach(() => {
  web.close();
  rmSync(root, { recursive: true, force: true });
});

test("installs a genuine release and can go back", async () => {
  publish("1.1.0");
  const updater = create();
  await updater.update();
  expect(served()).toBe("1.1.0");
  await updater.goBack();
  expect(served()).toBe("1.0.0");
  expect(await updater.status()).toMatchObject({ current: "1.0.0", failed: "1.1.0", latest: { version: "1.1.0" } });
});

test.each([
  ["signed by someone else", { key: generateKeyPairSync("rsa", { modulusLength: 2048 }).privateKey }, /not a genuine/],
  ["holding another version", { holds: "0.9.0" }, /does not hold/],
  ["that needs a newer container", { container: 2 }, /new container image/],
])("refuses a release %s", async (_, options, message) => {
  publish("1.1.0", options);
  await expect(create().update()).rejects.toThrow(message);
  expect(served()).toBe("1.0.0");
});

test("refuses an older release", async () => {
  publish("0.9.0");
  await expect(create().update()).rejects.toThrow(/no newer version/);
});

test("returns to the earlier version when the new one is not served", async () => {
  publish("1.1.0");
  await expect(create(async () => { throw new Error("down"); }).update()).rejects.toThrow(/earlier one is back/);
  expect(served()).toBe("1.0.0");
});

test("keeps an update over a restart, until the image is newer", async () => {
  publish("1.1.0");
  await create().update();
  await store.start();
  expect(served()).toBe("1.1.0");
  site(path.join(root, "image"), "1.2.0");
  await store.start();
  expect(readlinkSync(path.join(root, "data/current"))).toBe(path.join(root, "image"));
});

test("only trusts an admin the music server vouches for", async () => {
  const answer = (user, status = "ok") => JSON.stringify({ "subsonic-response": { status, user } });
  const ask = (body) => {
    files["/rest/getUser.view"] = body;
    return isAdmin(feedUrl, { username: "Colin", token: "t", salt: "s" });
  };
  expect(await ask(answer({ username: "colin", adminRole: true }))).toBe(true);
  expect(await ask(answer({ username: "colin", adminRole: false }))).toBe(false);
  expect(await ask(answer({ username: "other", adminRole: true }))).toBe(false);
  expect(await ask(answer(undefined, "failed"))).toBe(false);
  expect(await isAdmin(feedUrl, null)).toBe(false);
});
