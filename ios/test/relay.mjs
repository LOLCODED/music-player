import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import path from "node:path";

export const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const readBody = async (request) => {
  const chunks = [];
  for await (const chunk of request) chunks.push(chunk);
  return Buffer.concat(chunks).toString();
};

/** Hands code to the agent inside the app, and serves the update files. */
export async function startRelay(feedDirectory) {
  let task = null;
  let count = 0;

  async function handle(request, response) {
    const { pathname } = new URL(request.url, "http://relay");
    if (pathname === "/next") return response.end(JSON.stringify(task ? { id: task.id, code: task.code } : {}));
    if (pathname === "/result") {
      const result = JSON.parse(await readBody(request));
      if (task?.id === result.id) task.resolve(result);
      return response.end("{}");
    }
    const file = await readFile(path.join(feedDirectory, path.basename(pathname))).catch(() => null);
    response.writeHead(file ? 200 : 404, { "Content-Type": "application/octet-stream" }).end(file);
  }

  const server = createServer((request, response) => {
    response.setHeader("Access-Control-Allow-Origin", "*");
    response.setHeader("Access-Control-Allow-Headers", "*");
    if (request.method === "OPTIONS") return response.end();
    response.setHeader("Content-Type", "application/json");
    return handle(request, response).catch((error) => response.destroy(error));
  });
  await new Promise((resolve) => server.listen(8410, "127.0.0.1", resolve));

  async function run(code, timeoutMs = 15_000) {
    const result = await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error(`No answer from the app: ${code.slice(0, 80)}`)), timeoutMs);
      task = { id: ++count, code, resolve: (value) => { clearTimeout(timer); resolve(value); } };
    }).finally(() => { task = null; });
    if (result.error) throw new Error(result.error);
    return result.value;
  }

  async function until(what, code, accept = Boolean, timeoutMs = 30_000) {
    const deadline = Date.now() + timeoutMs;
    let last;
    while (Date.now() < deadline) {
      try {
        last = await run(code, 5_000);
        if (accept(last)) return last;
      } catch (error) {
        last = error.message;
      }
      await pause(400);
    }
    throw new Error(`Timed out waiting for ${what}. Last answer: ${JSON.stringify(last)}`);
  }

  return { run, until, close: () => server.close() };
}
