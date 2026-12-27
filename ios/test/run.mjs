import { execFileSync } from "node:child_process";
import { cpSync, mkdirSync, rmSync } from "node:fs";
import path from "node:path";
import { readParts } from "../../scripts/parts.mjs";
import { buildRelease, buildWeb, publish, useTestKey } from "./builds.mjs";
import { startFront } from "./front.mjs";
import { makeGappedPlaylist, songs, startNavidrome } from "./navidrome.mjs";
import { startRelay } from "./relay.mjs";
import { createSteps } from "./steps.mjs";

const APP_ID = "com.lolcoded.cascade";
const out = path.resolve("ios/test/out");
const feed = path.join(out, "feed");
const derived = path.join(out, "derived");
const built = path.join(derived, "Build/Products/Debug-iphonesimulator/App.app");
const sh = (command, args) => execFileSync(command, args, { stdio: "inherit" });
const simctl = (...args) => sh("xcrun", ["simctl", ...args]);
const plist = (file, command) => sh("/usr/libexec/PlistBuddy", ["-c", command, file]);

function buildApp() {
  useTestKey();
  buildRelease("1.6.0");
  buildRelease("1.6.1", { broken: true });
  buildRelease("1.7.0");
  buildWeb("1.8.0");
  cpSync("dist", path.join(out, "newer-web"), { recursive: true });
  buildWeb("1.5.0");
  sh("npx", ["cap", "sync", "ios"]);
  plist("ios/App/App/Info.plist", "Add :NSAppTransportSecurity:NSAllowsArbitraryLoads bool true");
  sh("xcodebuild", [
    "-project", "ios/App/App.xcodeproj", "-scheme", "App", "-configuration", "Debug", "-quiet",
    "-destination", "generic/platform=iOS Simulator", "-derivedDataPath", derived,
    "IPHONEOS_DEPLOYMENT_TARGET=26.0", "ONLY_ACTIVE_ARCH=YES", "ARCHS=arm64", "CODE_SIGN_IDENTITY=-", "build",
  ]);
}

function createDevice(name) {
  const open = () => simctl("launch", name, APP_ID);
  const install = (app) => simctl("install", name, app);
  return {
    open,
    start: () => { simctl("bootstatus", name, "-b"); install(built); open(); },
    leave: () => simctl("launch", name, "com.apple.Preferences"),
    relaunch: () => { simctl("terminate", name, APP_ID); open(); },
    screenshot: (label) => simctl("io", name, "screenshot", path.join(out, `${label}.png`)),
    installNewerBuild: () => {
      const newer = path.join(out, "Newer.app");
      cpSync(built, newer, { recursive: true });
      cpSync(path.join(out, "newer-web"), path.join(newer, "public"), { recursive: true });
      plist(path.join(newer, "Info.plist"), "Set :CFBundleShortVersionString 1.8.0");
      sh("codesign", ["--force", "--sign", "-", "--preserve-metadata=entitlements", newer]);
      simctl("terminate", name, APP_ID);
      install(newer);
      open();
    },
  };
}

async function main() {
  mkdirSync(out, { recursive: true });
  if (!process.argv.includes("--skip-build")) buildApp();
  rmSync(path.join(out, "navidrome"), { recursive: true, force: true });
  const { server, music } = await startNavidrome(process.env.NAVIDROME_BIN, path.join(out, "navidrome"));
  const playlistId = await makeGappedPlaylist(music);
  publish(feed, null);
  const stopFront = startFront(out);
  const app = await startRelay(feed);
  const device = createDevice(process.env.SIMULATOR ?? "iPhone 17 Pro");
  const steps = createSteps({ app, device, iosPart: readParts().ios.version, publish: (...args) => publish(feed, ...args) });
  try {
    device.start();
    await steps.signIn();
    await steps.removeFromGappedPlaylist(playlistId);
    await steps.keepADownload((await songs())[0]);
    await steps.play();
    for (const step of ["needsMac", "updateServer", "forged", "update", "brokenUpdate", "relaunch", "switchAfterAway", "newMacBuild"]) await steps[step]();
  } catch (error) {
    device.screenshot("stopped");
    steps.results.push({ what: error.message, passed: false });
    console.log(`FAIL ${error.message}`);
  } finally {
    app.close();
    stopFront();
    server.kill();
  }
  const failed = steps.results.filter(({ passed }) => !passed);
  console.log(`${steps.results.length - failed.length} passed, ${failed.length} failed`);
  process.exit(failed.length ? 1 : 0);
}

await main();
