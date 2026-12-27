import type { UpdateAction, UpdatesState } from "../types/updates";
import { isNewer } from "./version";

export interface UpdateRow {
  label: string;
  hint?: string;
  from?: string;
  version: string;
  action?: { label: string; run: UpdateAction };
}

export interface UpdateView {
  version: string;
  title: string;
  detail: string;
  action?: { label: string; run: UpdateAction; hint: string };
  notes: string[];
  // What the quiet notice says, when there is something to do.
  notice: string | null;
}

type Draft = Omit<UpdateView, "notes" | "notice"> & { notes?: string[]; notice?: string };

function deviceView({ device, deviceName, version }: UpdatesState): Draft | null {
  if (!("release" in device)) return null;
  const { release } = device;
  const place = deviceName.replace("This", "this");
  switch (device.status) {
    case "ready":
      return {
        version: release.version,
        title: `Ready on ${place}`,
        detail: "Downloaded and checked",
        action: { label: "Switch now", run: "switch", hint: "Music keeps playing. Otherwise it switches by itself the next time you open the app." },
        notes: release.notes,
        notice: "Update ready",
      };
    case "downloading":
      return { version: release.version, title: "Downloading", detail: `You have ${version}`, notes: release.notes };
    case "needsMac":
      return {
        version: release.version,
        title: "Needs your Mac",
        detail: `This one changes the ${place.replace("this ", "")} app itself`,
        action: { label: "Show Mac steps", run: "macSteps", hint: `You stay on ${version}, which keeps working.` },
        notes: release.notes,
        notice: "Needs your Mac",
      };
    default:
      return {
        version,
        title: "Went back",
        detail: `${release.version} did not start on ${place}`,
        action: { label: "Try again", run: "retryDevice", hint: `Your queue and downloads are untouched. ${release.version} is skipped until you try it again.` },
        notes: release.notes,
      };
  }
}

function serverView({ server, version }: UpdatesState): Draft | null {
  if (!server?.latest) return null;
  const { latest, current, failed, needsImage, canUpdate } = server;
  const shared = { version: latest.version, notes: latest.notes };
  if (needsImage) {
    return { ...shared, title: "Needs a new container", detail: `The server has ${current}. Pull the new image to get this one.`, notice: canUpdate ? "New container" : undefined };
  }
  if (!canUpdate) return { ...shared, version, title: `${latest.version} is out`, detail: "An admin of the music server can install it." };
  if (failed === latest.version) {
    return {
      ...shared,
      version: current,
      title: "Went back",
      detail: `${failed} did not start`,
      action: { label: "Try again", run: "updateServer", hint: `${failed} is skipped until you try it again.` },
    };
  }
  return {
    ...shared,
    title: "New version",
    detail: `The server has ${current}`,
    action: { label: "Update server", run: "updateServer", hint: "Music keeps playing. Open tabs are then offered a reload." },
    notice: "Update",
  };
}

function tabView({ tabVersion, version }: UpdatesState): Draft | null {
  if (!tabVersion) return null;
  return {
    version: tabVersion,
    title: "Ready to load",
    detail: `This tab still runs ${version}`,
    action: { label: "Reload", run: "reload", hint: "Pauses the music. Your queue and place in the song are kept." },
    notice: "Reload for",
  };
}

function publishedView({ published, version }: UpdatesState): Draft | null {
  if (!published || !isNewer(published.version, version)) return null;
  return {
    version: published.version,
    title: "New version",
    detail: `You have ${version}. Whoever runs this server can install it.`,
    notes: published.notes,
  };
}

function currentView({ version, device, server }: UpdatesState): Draft {
  const unknown = device.status === "unreachable" || server?.checkFailed;
  if (device.status === "checking") return { version, title: "Checking", detail: "Looking for a newer version" };
  return unknown
    ? { version, title: "Your version", detail: "Could not check for a newer one" }
    : { version, title: "Your version", detail: "No newer version found" };
}

export function describeUpdates(state: UpdatesState): UpdateView {
  const view = tabView(state) ?? deviceView(state) ?? serverView(state) ?? publishedView(state) ?? currentView(state);
  return { ...view, notes: view.notes ?? [], notice: view.notice ?? null };
}

export function updateRows(state: UpdatesState): UpdateRow[] {
  const { version, deviceName, device, server, tabVersion, isNative } = state;
  const waiting = tabVersion ?? (device.status === "ready" ? device.release.version : null);
  const rows: UpdateRow[] = [{ label: deviceName, from: waiting ? version : undefined, version: waiting ?? version }];
  if (!server) return rows;
  const updatable = !!server.latest && !server.needsImage && server.canUpdate && server.failed !== server.latest.version;
  rows.push({
    label: "Server",
    hint: server.latest ? undefined : "Up to date",
    from: updatable ? server.current : undefined,
    version: updatable ? server.latest!.version : server.current,
    action: isNative && updatable ? { label: "Update", run: "updateServer" } : undefined,
  });
  return rows;
}
