import { execFileSync, spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, renameSync } from "node:fs";
import path from "node:path";
import { FRONT } from "./front.mjs";
import { pause } from "./relay.mjs";

export const SERVER = process.env.NAVIDROME_URL ?? "http://127.0.0.1:4533";
const USER = "admin";
const PASSWORD = "testpass";
const salt = "abc";
const token = createHash("md5").update(PASSWORD + salt).digest("hex");

export const login = { serverUrl: process.env.APP_SERVER_URL ?? FRONT, username: USER, token, salt, appName: "CascadeMusicPlayer", apiVersion: "1.16.1" };

export async function subsonic(action, params = {}) {
  const query = new URLSearchParams({ u: USER, t: token, s: salt, v: "1.16.1", c: "test", f: "json" });
  for (const [key, value] of Object.entries(params)) [value].flat().forEach((item) => query.append(key, item));
  const payload = (await (await fetch(`${SERVER}/rest/${action}.view?${query}`)).json())["subsonic-response"];
  if (payload.status !== "ok") throw new Error(`${action}: ${payload.error.message}`);
  return payload;
}

export function makeSongs(directory) {
  mkdirSync(directory, { recursive: true });
  for (let track = 1; track <= 5; track += 1) {
    const tags = { title: `Tone ${track}`, artist: "Test Artist", album: "Test Album", track };
    execFileSync("ffmpeg", [
      "-loglevel", "error", "-y", "-f", "lavfi", "-i", `sine=frequency=${200 * track}:duration=600`,
      ...Object.entries(tags).flatMap(([name, value]) => ["-metadata", `${name}=${value}`]),
      path.join(directory, `${track}.mp3`),
    ]);
  }
}

export async function startNavidrome(binary, directory) {
  const music = path.join(directory, "music");
  makeSongs(music);
  const server = spawn(binary, ["--datafolder", path.join(directory, "data"), "--musicfolder", music], { stdio: "ignore" });
  for (let attempt = 0; attempt < 40; attempt += 1) {
    if (await fetch(`${SERVER}/ping`).then((response) => response.ok, () => false)) break;
    await pause(500);
  }
  await fetch(`${SERVER}/auth/createAdmin`, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ username: USER, password: PASSWORD }),
  });
  await scan();
  return { server, music };
}

export async function scan() {
  await subsonic("startScan", { fullScan: "true" });
  do await pause(700);
  while ((await subsonic("getScanStatus")).scanStatus.scanning);
}

export async function songs() {
  const { song = [] } = (await subsonic("search3", { query: "", songCount: 50 })).searchResult3;
  return song.sort((a, b) => a.title.localeCompare(b.title));
}

/** A playlist of five songs whose second file has gone missing. */
export async function makeGappedPlaylist(music) {
  const songId = (await songs()).map((song) => song.id);
  const { playlist } = await subsonic("createPlaylist", { name: "Gapped", songId });
  renameSync(path.join(music, "2.mp3"), path.join(music, "..", "2.mp3"));
  await scan();
  return playlist.id;
}

export const playlistTitles = async (id) =>
  ((await subsonic("getPlaylist", { id })).playlist.entry ?? []).map((song) => song.title);
