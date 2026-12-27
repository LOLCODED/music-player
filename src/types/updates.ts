export interface Release {
  version: string;
  notes: string[];
}

export interface AppRelease extends Release {
  bundle: string;
  signature: string;
  ios: number;
}

export interface ServerUpdater {
  current: string;
  previous: string | null;
  failed: string | null;
  latest: Release | null;
  needsImage: boolean;
  checkFailed: boolean;
  canUpdate: boolean;
}

export type DeviceUpdate =
  | { status: "current" | "checking" | "unreachable" }
  | { status: "downloading" | "ready" | "needsMac" | "wentBack"; release: Release };

export interface UpdatesState {
  version: string;
  isNative: boolean;
  deviceName: string;
  // Set when the server already serves another version than this tab runs.
  tabVersion: string | null;
  device: DeviceUpdate;
  server: ServerUpdater | null;
  // Found by looking at GitHub, where no updater can say it.
  published: Release | null;
}

export type UpdateAction = "reload" | "switch" | "retryDevice" | "macSteps" | "updateServer";
