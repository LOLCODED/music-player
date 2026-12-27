import type { ServerUpdater, UpdatesState } from "../types/updates";
import { describeUpdates, updateRows } from "./updateView";

const release = { version: "1.6.0", notes: ["One"] };
const base: UpdatesState = {
  version: "1.5.0", isNative: false, deviceName: "This browser", tabVersion: null,
  device: { status: "current" }, server: null, published: null,
};
const server: ServerUpdater = {
  current: "1.5.0", previous: null, failed: null, latest: release, needsImage: false, checkFailed: false, canUpdate: true,
};

test("stays quiet when nothing is newer", () => {
  expect(describeUpdates(base)).toMatchObject({ version: "1.5.0", notice: null, notes: [] });
  expect(describeUpdates({ ...base, published: { version: "1.5.0", notes: [] } }).title).toBe("Your version");
});

test("offers an admin the server update", () => {
  const view = describeUpdates({ ...base, server });
  expect(view.action?.run).toBe("updateServer");
  expect(view).toMatchObject({ version: "1.6.0", notice: "Update", notes: ["One"] });
});

test("does not bother people who can't update the server", () => {
  const view = describeUpdates({ ...base, server: { ...server, canUpdate: false } });
  expect(view.action).toBeUndefined();
  expect(view.notice).toBeNull();
});

test("asks for a new container instead of offering a button", () => {
  const view = describeUpdates({ ...base, server: { ...server, needsImage: true } });
  expect(view.action).toBeUndefined();
  expect(view.title).toBe("Needs a new container");
});

test("says a version was given up on, without a notice", () => {
  const view = describeUpdates({ ...base, server: { ...server, failed: "1.6.0" } });
  expect(view).toMatchObject({ title: "Went back", version: "1.5.0", notice: null });
});

test("offers a reload before anything else", () => {
  expect(describeUpdates({ ...base, server, tabVersion: "1.6.0" }).action?.run).toBe("reload");
});

test("on iOS, tells a web update from one that needs a Mac", () => {
  const ios = { ...base, isNative: true, deviceName: "This iPhone" };
  expect(describeUpdates({ ...ios, device: { status: "ready", release } }).action?.run).toBe("switch");
  expect(describeUpdates({ ...ios, device: { status: "needsMac", release } }).action?.run).toBe("macSteps");
  expect(describeUpdates({ ...ios, device: { status: "wentBack", release } })).toMatchObject({ version: "1.5.0", notice: null });
});

test("on iOS, the server keeps its own button", () => {
  const rows = updateRows({ ...base, isNative: true, deviceName: "This iPhone", server, device: { status: "ready", release } });
  expect(rows[0]).toMatchObject({ from: "1.5.0", version: "1.6.0" });
  expect(rows[1].action?.run).toBe("updateServer");
});
