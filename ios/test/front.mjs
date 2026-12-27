import { spawn } from "node:child_process";
import { cpSync, mkdirSync, rmSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { createServer, request as forward } from "node:http";
import path from "node:path";

const NAVIDROME_PORT = 4533;
const UPDATER_PORT = 8099;
const FRONT_PORT = 4540;

export const FRONT = `http://127.0.0.1:${FRONT_PORT}`;

function pass(request, response, port) {
  const target = forward({ host: "127.0.0.1", port, path: request.url, method: request.method, headers: request.headers }, (answer) => {
    response.writeHead(answer.statusCode, answer.headers);
    answer.pipe(response);
  });
  target.on("error", () => response.writeHead(502).end());
  request.pipe(target);
}

/** Stands in for the container: the music server and the updater behind one address. */
export function startFront(out) {
  const data = path.join(out, "container/data");
  const image = path.join(out, "container/image");
  rmSync(path.join(out, "container"), { recursive: true, force: true });
  mkdirSync(data, { recursive: true });
  cpSync("dist", image, { recursive: true });
  for (const file of ["parts.json", "update-key.pub.pem"]) cpSync(file, path.join(out, "container/updater", file));
  cpSync("docker/updater", path.join(out, "container/updater"), { recursive: true });

  const env = {
    ...process.env, DATA_DIR: data, IMAGE_DIR: image, SITE_URL: FRONT, SUBSONIC_URL: `http://127.0.0.1:${NAVIDROME_PORT}`, UPDATE_FEED_URL: "http://127.0.0.1:8410",
  };
  const script = path.join(out, "container/updater/server.mjs");
  const updater = spawn("sh", ["-c", `node "${script}" --start-only && exec node "${script}"`], { env, stdio: "inherit" });

  const server = createServer((request, response) => {
    if (request.url.startsWith("/updater/")) return pass(request, response, UPDATER_PORT);
    if (!request.url.startsWith("/version.json")) return pass(request, response, NAVIDROME_PORT);
    return readFile(path.join(data, "current/version.json")).then((file) => response.end(file), () => response.writeHead(404).end());
  }).listen(FRONT_PORT, "127.0.0.1");

  return () => { server.close(); server.closeAllConnections(); updater.kill(); };
}
