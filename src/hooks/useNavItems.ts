import { useAuth } from "../contexts/AuthContext";
import { useDownloads } from "../contexts/DownloadsContext";
import { DOWNLOADS_ITEM, NAV_ITEMS, OFFLINE_HOME_ITEM, type NavItem } from "../components/navItems";

const WITH_DOWNLOADS = [...NAV_ITEMS, DOWNLOADS_ITEM];
// Offline, what's on this iPhone comes first; downloads are managed from there.
const OFFLINE = [OFFLINE_HOME_ITEM, ...NAV_ITEMS];

export function useNavItems(): NavItem[] {
  const { isOffline } = useAuth();
  const { available } = useDownloads();
  if (isOffline) return OFFLINE;
  return available ? WITH_DOWNLOADS : NAV_ITEMS;
}
