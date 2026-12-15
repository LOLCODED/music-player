import { Disc3, Download, Heart, ListMusic, Music, Server, Settings, Smartphone } from "lucide-react";
import type { LucideIcon } from "lucide-react";

export interface NavItem {
  to: string;
  label: string;
  Icon: LucideIcon;
  // Detail routes (e.g. /album/:id) that should keep this item highlighted.
  activePrefix?: string;
}

export const NAV_ITEMS: NavItem[] = [
  { to: "/songs", label: "Songs", Icon: Music },
  { to: "/albums", label: "Albums", Icon: Disc3, activePrefix: "/album/" },
  { to: "/playlists", label: "Playlists", Icon: ListMusic, activePrefix: "/playlist/" },
  { to: "/favorites", label: "Favorites", Icon: Heart },
];

// Only where downloads can be kept (the iOS app).
export const DOWNLOADS_ITEM: NavItem = { to: "/downloads", label: "Downloads", Icon: Download };

// Where the app starts while offline: what's downloaded to this device.
export const OFFLINE_HOME_ITEM: NavItem = { to: "/offline", label: "Offline", Icon: Smartphone };

export const CONNECTIONS_ITEM: NavItem = { to: "/connections", label: "Connections", Icon: Server };

export const SETTINGS_ITEM: NavItem = { to: "/settings", label: "Settings", Icon: Settings };

export function isNavItemActive(pathname: string, item: NavItem): boolean {
  return (
    pathname === item.to ||
    (item.activePrefix !== undefined && pathname.startsWith(item.activePrefix))
  );
}
