import { readFileSync, writeFileSync } from "node:fs";
import { login, playlistTitles } from "./navidrome.mjs";
import { pause } from "./relay.mjs";

const PLUGINS = "const { LiveUpdate, NativePlayer, Downloads } = Capacitor.Plugins;";
const button = (label) => `[...document.querySelectorAll("button")].find((b) => b.textContent.trim() === ${JSON.stringify(label)})`;

export function createSteps({ app, publish, device, iosPart }) {
  const results = [];
  const expect = (what, passed, detail = "") => {
    results.push({ what, passed });
    console.log(`${passed ? "PASS" : "FAIL"} ${what}${detail === "" ? "" : ` (${JSON.stringify(detail)})`}`);
  };
  const click = (label) => app.until(`the ${label} button`, `const b = ${button(label)}; if (!b || b.disabled) return false; setTimeout(() => b.click(), 50); return true;`);
  const text = (selector) => `return document.querySelector(${JSON.stringify(selector)})?.textContent ?? null;`;
  const goTo = (route) => app.run(`setTimeout(() => { location.href = ${JSON.stringify(route)}; }, 50);`).then(() => pause(2500));
  const heading = () => app.run(text(".update-summary strong"));
  const running = () => app.run(`return (await (await fetch("/version.json")).json()).version;`);
  const player = () => app.run(`${PLUGINS} const s = await NativePlayer.getState(); return { playing: s.playing, time: s.time, tracks: s.tracks.length };`);
  const openUpdates = async (title) => {
    await goTo("/updates");
    return app.until(`"${title}" on the updates page`, text(".update-summary strong"), (value) => value === title, 45_000);
  };

  async function signIn() {
    await app.until("the app to open", "return true;", Boolean, 120_000);
    await app.until("the sign-in", `localStorage.setItem("subsonicConfig", ${JSON.stringify(JSON.stringify(login))}); return true;`);
    await goTo("/songs");
    await app.until("the songs", `return document.querySelectorAll(".content-table-row").length;`);
    expect("the built-in version runs", (await running()) === "1.5.0", await running());
  }

  async function removeFromGappedPlaylist(id) {
    await goTo(`/playlist/${id}`);
    await app.until("the playlist", `return document.querySelectorAll(".track-row:not(.header)").length === 4;`);
    await app.run(`const row = [...document.querySelectorAll(".track-row:not(.header)")].find((r) => r.textContent.includes("Tone 4")); row.querySelector('[aria-haspopup="dialog"]').click();`);
    await click("Remove from playlist");
    await click("Remove");
    await pause(2500);
    const left = await playlistTitles(id);
    expect("removing a song from a playlist with an unavailable one removes that song", left.join() === "Tone 1,Tone 3,Tone 5", left);
  }

  async function keepADownload() {
    await goTo("/songs");
    await app.until("a download button", `const b = document.querySelector(".download-status.is-none"); if (!b) return false; b.click(); return true;`);
    await app.until("the download choice", `const b = [...document.querySelectorAll(".btn-primary")].find((x) => /download/i.test(x.textContent)); if (!b || b.disabled) return false; b.click(); return true;`);
    await app.until("the download", `return !!document.querySelector(".download-status.is-downloaded");`, Boolean, 60_000);
    expect("a song can be downloaded", await downloadKept());
  }
  const downloadKept = () => app.run(`${PLUGINS} return Object.values((await Downloads.getStatus()).files).some((bytes) => bytes > 100000);`);

  async function play() {
    await goTo("/songs");
    await app.until("a song to be queued", `${PLUGINS} if ((await NativePlayer.getState()).tracks.length) return true; document.querySelector(".content-table-row")?.click(); await new Promise((r) => setTimeout(r, 1500)); return false;`);
    await app.until("music", `${PLUGINS} const s = await NativePlayer.getState(); return s.playing && s.time > 1;`);
  }

  async function needsMac() {
    publish("1.6.0", (release) => { release.ios = iosPart + 1; });
    await openUpdates("Needs your Mac");
    const { bundleIds } = await app.run(`${PLUGINS} return LiveUpdate.getDownloadedBundles();`);
    expect("a version that needs a Mac build is announced and not downloaded", bundleIds.length === 0, bundleIds);
    device.screenshot("needs-mac");
  }

  async function updateServer() {
    const servedByServer = async () => (await (await fetch(`${login.serverUrl}/version.json`)).json()).version;
    await app.until("the server's own button", `const row = [...document.querySelectorAll(".update-row")].find((r) => r.textContent.includes("Server")); const b = row?.querySelector("button"); if (!b || b.disabled) return false; b.click(); return true;`);
    await app.until("the server update", `return [...document.querySelectorAll(".update-row")].some((r) => r.textContent.includes("Up to date"));`);
    expect("the server can be updated from the iPhone", (await servedByServer()) === "1.6.0", await servedByServer());
    expect("which leaves the iPhone on its own version", (await running()) === "1.5.0");
  }

  async function forged() {
    publish("1.6.0", (_, bundle) => {
      const bytes = readFileSync(bundle);
      bytes[500] ^= 1;
      writeFileSync(bundle, bytes);
    });
    await openUpdates("Your version");
    const { bundleIds } = await app.run(`${PLUGINS} return LiveUpdate.getDownloadedBundles();`);
    expect("a tampered download is refused", bundleIds.length === 0 && (await running()) === "1.5.0", bundleIds);
  }

  async function update() {
    publish("1.6.0");
    await openUpdates("Ready on this iPhone");
    device.screenshot("ready");
    const before = await player();
    await click("Switch now");
    await app.until("version 1.6.0", `return (await (await fetch("/version.json")).json()).version;`, (version) => version === "1.6.0");
    const after = await player();
    expect("switches to 1.6.0", true);
    expect("music plays through the switch", after.playing && after.time > before.time && after.tracks === before.tracks, { before, after });
    await pause(2500);
    expect("still playing once the new version has loaded", (await player()).playing);
    expect("downloaded songs are kept", await downloadKept());
  }

  async function brokenUpdate() {
    publish("1.6.1", undefined);
    await openUpdates("Ready on this iPhone");
    const before = await player();
    await click("Switch now");
    await app.until("the broken version", `return (await (await fetch("/version.json")).json()).version;`, (version) => version === "1.6.1");
    const back = await app.until("the way back", `return document.documentElement.dataset.started && (await (await fetch("/version.json")).json()).version;`, (version) => version === "1.6.0", 45_000);
    expect("a version that does not start gives way to the last one that did", back === "1.6.0");
    const after = await player();
    expect("music plays through the failed update", after.playing && after.time > before.time, { before, after });
    await openUpdates("Went back");
    expect("the failed version is skipped", (await heading()) === "Went back");
    expect("downloaded songs are still kept", await downloadKept());
    device.screenshot("went-back");
  }

  async function relaunch() {
    device.relaunch();
    await pause(6000);
    expect("the good version survives a relaunch", (await app.until("the app", `return (await (await fetch("/version.json")).json()).version;`)) === "1.6.0");
  }

  async function switchAfterAway() {
    publish("1.7.0");
    await openUpdates("Ready on this iPhone");
    device.leave();
    await pause(65_000);
    device.open();
    const version = await app.until("the switch", `return (await (await fetch("/version.json")).json()).version;`, (value) => value === "1.7.0").catch(running);
    expect("switches by itself after a while away", version === "1.7.0", version);
  }

  async function newMacBuild() {
    publish(null);
    device.installNewerBuild();
    await pause(6000);
    const version = await app.until("the new build", `return (await (await fetch("/version.json")).json()).version;`);
    expect("a new Mac build replaces the downloaded version", version === "1.8.0", version);
    expect("downloaded songs survive a new Mac build", await downloadKept());
  }

  async function explain() {
    const facts = await app.run(`${PLUGINS} const s = await NativePlayer.getState(); return { page: location.pathname, mini: !!document.querySelector(".player-mini"), playing: s.playing, time: s.time, tracks: s.tracks.length, firstUrl: s.tracks[0]?.url.replace(/[?].*/, ""), stored: localStorage.getItem("deviceUpdates"), heading: document.querySelector(".update-summary")?.textContent, problems: window.testProblems };`).catch((error) => error.message);
    console.log("  app says", JSON.stringify(facts, null, 1));
  }

  async function attempt(name, ...args) {
    try {
      await steps[name](...args);
      return true;
    } catch (error) {
      expect(`${name}: ${error.message}`, false);
      device.screenshot(`stopped-${name}`);
      await explain();
      return false;
    }
  }

  const steps = { signIn, removeFromGappedPlaylist, keepADownload, play, needsMac, updateServer, forged, update, brokenUpdate, relaunch, switchAfterAway, newMacBuild };
  return { results, attempt };
}
