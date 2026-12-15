import {
  EMPTY_INDEX,
  allWantedFiles,
  emptyLibrary,
  parseIndex,
  wantedFiles,
  type OfflineIndex,
  type OfflineLibrary,
  type WantedFile,
} from "../utils/offlineIndex";
import { Downloads, downloadsAvailable } from "./DownloadsPlugin";

export interface OfflineState {
  loaded: boolean;
  index: OfflineIndex;
  root: string;
  // Complete files and their size in bytes.
  files: Record<string, number>;
  // Files still downloading, 0–1 (0 while waiting or when the size is unknown).
  progress: Record<string, number>;
  failed: Record<string, string>;
}

export type DownloadUrlBuilder = (wanted: WantedFile) => string;

let state: OfflineState = { loaded: false, index: EMPTY_INDEX, root: "", files: {}, progress: {}, failed: {} };
const listeners = new Set<() => void>();
let loading: Promise<void> | null = null;
let indexWrites: Promise<void> = Promise.resolve();

function setState(patch: Partial<OfflineState>): void {
  state = { ...state, ...patch };
  listeners.forEach((listener) => listener());
}

function without<T>(record: Record<string, T>, keys: Iterable<string>): Record<string, T> {
  const next = { ...record };
  for (const key of keys) delete next[key];
  return next;
}

function listenForDownloads(): void {
  void Downloads.addListener("progress", ({ file, written, expected }) => {
    if (!(file in state.progress)) return;
    setState({ progress: { ...state.progress, [file]: expected > 0 ? Math.min(written / expected, 1) : 0 } });
  });
  void Downloads.addListener("finished", ({ file, bytes }) => {
    setState({ files: { ...state.files, [file]: bytes }, progress: without(state.progress, [file]) });
    // Removed while it was still downloading.
    if (!allWantedFiles(state.index).has(file)) void removeUnwanted();
  });
  void Downloads.addListener("failed", ({ file, message }) => {
    setState({ progress: without(state.progress, [file]), failed: { ...state.failed, [file]: message } });
  });
}

/** Reads what's downloaded from the device. Safe to call repeatedly. */
function load(): Promise<void> {
  if (!downloadsAvailable()) return Promise.resolve();
  loading ??= (async () => {
    listenForDownloads();
    const [{ json }, status] = await Promise.all([Downloads.readIndex(), Downloads.getStatus()]);
    setState({
      loaded: true,
      index: parseIndex(json),
      root: status.root,
      files: status.files,
      progress: Object.fromEntries(status.active.map((file) => [file, 0])),
    });
  })().catch((err) => {
    loading = null;
    throw err;
  });
  return loading;
}

function saveIndex(index: OfflineIndex): Promise<void> {
  indexWrites = indexWrites.catch(() => {}).then(() => Downloads.writeIndex({ json: JSON.stringify(index) }));
  return indexWrites;
}

async function removeUnwanted(): Promise<void> {
  const wanted = allWantedFiles(state.index);
  const stale = [...Object.keys(state.files), ...Object.keys(state.progress)].filter((f) => !wanted.has(f));
  if (!stale.length) return;
  setState({
    files: without(state.files, stale),
    progress: without(state.progress, stale),
    failed: without(state.failed, stale),
  });
  await Downloads.remove({ files: stale });
}

/** Starts every download the library still needs, retrying ones that failed. */
async function downloadMissing(connection: string, urlFor: DownloadUrlBuilder): Promise<void> {
  await load();
  const library = state.index.libraries[connection];
  if (!library) return;
  const missing = wantedFiles(library).filter((w) => !(w.file in state.files) && !(w.file in state.progress));
  if (!missing.length) return;
  const files = missing.map((w) => w.file);
  setState({
    progress: { ...state.progress, ...Object.fromEntries(files.map((f) => [f, 0])) },
    failed: without(state.failed, files),
  });
  await Downloads.enqueue({ items: missing.map((w) => ({ file: w.file, url: urlFor(w) })) });
}

async function updateLibrary(connection: string, change: (library: OfflineLibrary) => OfflineLibrary): Promise<void> {
  await load();
  const library = change(state.index.libraries[connection] ?? emptyLibrary(connection));
  const index = { ...state.index, libraries: { ...state.index.libraries, [connection]: library } };
  setState({ index });
  await saveIndex(index);
  await removeUnwanted();
}

async function removeEverything(): Promise<void> {
  await load();
  setState({ index: EMPTY_INDEX });
  await saveIndex(EMPTY_INDEX);
  await removeUnwanted();
}

export const offlineStore = {
  getSnapshot: (): OfflineState => state,
  subscribe(listener: () => void): () => void {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
  load,
  updateLibrary,
  downloadMissing,
  removeEverything,
};
