import { useDownloads } from "../contexts/DownloadsContext";
import { DOWNLOADS_ITEM, NAV_ITEMS, type NavItem } from "../components/navItems";

const WITH_DOWNLOADS = [...NAV_ITEMS, DOWNLOADS_ITEM];

export function useNavItems(): NavItem[] {
  return useDownloads().available ? WITH_DOWNLOADS : NAV_ITEMS;
}
