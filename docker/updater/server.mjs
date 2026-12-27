import { readFileSync } from "node:fs";
import { createServer } from "node:http";
import { isAdmin, readCredentials } from "./admin.mjs";
import { createStore } from "./store.mjs";
import { createUpdater } from "./updater.mjs";

const {
  SUBSONIC_URL,
  UPDATE_FEED_URL = "https://github.com/LOLCODED/music-player/releases/latest/download",
  DATA_DIR = "/var/lib/cascade",
  IMAGE_DIR = "/usr/share/nginx/html",
  SITE_URL = "http://127.0.0.1",
  PORT = "8099",
} = process.env;

const local = (name) => readFileSync(new URL(name, import.meta.url), "utf8");

const store = createStore(DATA_DIR, IMAGE_DIR);
const updater = createUpdater({
  store,
  feedUrl: UPDATE_FEED_URL.replace(/\/$/, ""),
  publicKey: local("./update-key.pub.pem"),
  containerPart: JSON.parse(local("./parts.json")).container.version,
  servedVersion: async () => (await (await fetch(`${SITE_URL}/version.json`, { signal: AbortSignal.timeout(5_000) })).json()).version,
});

const reply = (response, code, body) => {
  response.writeHead(code, { "Content-Type": "application/json", "Cache-Control": "no-store" });
  response.end(JSON.stringify(body));
};

async function allowed(request) {
  try {
    return await isAdmin(SUBSONIC_URL, readCredentials(request.headers));
  } catch (error) {
    console.error(`updater: could not ask the music server who is signed in: ${error.message}`);
    return false;
  }
}

const ACTIONS = { "/updater/update": updater.update, "/updater/rollback": updater.goBack };

async function handle(request, response) {
  const { pathname, searchParams } = new URL(request.url, "http://updater");
  if (request.method === "GET" && pathname === "/updater/status") {
    await updater.check(searchParams.has("refresh"));
    return reply(response, 200, { ...(await updater.status()), canUpdate: await allowed(request) });
  }
  const action = request.method === "POST" && ACTIONS[pathname];
  if (!action) return reply(response, 404, { error: "Not found" });
  if (!(await allowed(request))) return reply(response, 403, { error: "Only an admin of the music server can do this." });
  await action();
  console.log(`updater: ${pathname} done, now serving ${(await store.describe()).current}`);
  return reply(response, 200, { ...(await updater.status()), canUpdate: true });
}

if (process.argv.includes("--start-only")) {
  await store.start();
} else {
  createServer((request, response) => {
    handle(request, response).catch((error) => {
      console.error(`updater: ${error.message}`);
      reply(response, 409, { error: error.message });
    });
  }).listen(Number(PORT), "127.0.0.1", () => console.log("updater: ready"));
}
