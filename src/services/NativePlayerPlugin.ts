import { Capacitor, registerPlugin, type PluginListenerHandle } from "@capacitor/core";
import type { RepeatMode } from "../types/player";

export interface NativeTrack {
  id: string;
  url: string;
  title: string;
  artist: string;
  album?: string;
  artworkUrl?: string;
  duration?: number;
  // The song as the web app knows it, returned untouched by getState.
  payload: string;
}

export interface NativeQueue {
  tracks: NativeTrack[];
  // Playback order as indexes into tracks; position points into it.
  order: number[];
  position: number;
  repeatMode: RepeatMode;
  // Queue context (album, source page, shuffle), returned untouched by getState.
  meta?: string;
}

export interface NativePlayerState extends NativeQueue {
  time: number;
  duration: number;
  playing: boolean;
}

export interface NativePlayerPlugin {
  setQueue(options: NativeQueue & { playing: boolean; startTime?: number }): Promise<void>;
  updateOrder(options: { order: number[]; position: number; meta?: string }): Promise<void>;
  setRepeatMode(options: { mode: RepeatMode }): Promise<void>;
  skipTo(options: { position: number }): Promise<void>;
  play(): Promise<void>;
  pause(): Promise<void>;
  next(): Promise<void>;
  previous(): Promise<void>;
  seek(options: { time: number }): Promise<void>;
  setVolume(options: { volume: number }): Promise<void>;
  stop(): Promise<void>;
  getState(): Promise<NativePlayerState>;
  addListener(event: "trackChanged", handler: (data: { position: number }) => void): Promise<PluginListenerHandle>;
  addListener(event: "playbackState", handler: (data: { playing: boolean; buffering: boolean }) => void): Promise<PluginListenerHandle>;
  addListener(event: "progress", handler: (data: { time: number; duration: number }) => void): Promise<PluginListenerHandle>;
  addListener(event: "error", handler: (data: { message: string }) => void): Promise<PluginListenerHandle>;
}

export const NativePlayer = registerPlugin<NativePlayerPlugin>("NativePlayer");

// On iOS the native player owns playback; the web <audio> element is used everywhere else.
export const isNativePlayback = (): boolean => Capacitor.isPluginAvailable("NativePlayer");
