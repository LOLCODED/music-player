import { Capacitor, registerPlugin, type PluginListenerHandle } from "@capacitor/core";

export interface DownloadStatus {
  // file:// URL of the folder every relative path lives under, ending in "/".
  root: string;
  files: Record<string, number>;
  active: string[];
}

export interface DownloadsPlugin {
  enqueue(options: { items: { file: string; url: string }[] }): Promise<void>;
  cancel(options: { files: string[] }): Promise<void>;
  remove(options: { files: string[] }): Promise<void>;
  getStatus(): Promise<DownloadStatus>;
  getStorage(): Promise<{ available: number; total: number }>;
  readIndex(): Promise<{ json?: string }>;
  writeIndex(options: { json: string }): Promise<void>;
  addListener(
    event: "progress",
    handler: (data: { file: string; written: number; expected: number }) => void
  ): Promise<PluginListenerHandle>;
  addListener(event: "finished", handler: (data: { file: string; bytes: number }) => void): Promise<PluginListenerHandle>;
  addListener(event: "failed", handler: (data: { file: string; message: string }) => void): Promise<PluginListenerHandle>;
}

export const Downloads = registerPlugin<DownloadsPlugin>("Downloads");

// Downloads are stored by the iOS app; the web build has nowhere durable to keep them.
export const downloadsAvailable = (): boolean => Capacitor.isPluginAvailable("Downloads");
