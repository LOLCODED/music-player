import React from "react";
import { Link, useLocation } from "react-router-dom";
import { LogOut } from "lucide-react";
import { useAuth } from "../contexts/AuthContext";
import { CONNECTIONS_ITEM, SETTINGS_ITEM, isNavItemActive, type NavItem } from "./navItems";
import { useNavItems } from "../hooks/useNavItems";
import UpdateNotice from "./UpdateNotice";
import { trackNumber } from "../utils/trackNumber";

const SIDEBAR_ICON_SIZE = 16;

const Sidebar: React.FC = () => {
  const location = useLocation();
  const { logout } = useAuth();
  const navItems = useNavItems();

  const renderLink = (item: NavItem, number?: number) => (
    <Link
      key={item.to}
      to={item.to}
      className={`sidebar-nav-link ${isNavItemActive(location.pathname, item) ? "active" : ""}`}
    >
      {number !== undefined && <span className="sidebar-nav-num">{trackNumber(number)}</span>}
      <item.Icon size={SIDEBAR_ICON_SIZE} />
      <span>{item.label}</span>
    </Link>
  );

  return (
    <div className="sidebar">
      <div className="sidebar-brand" aria-hidden="true">
        <span>CAS</span>
        <span>CADE</span>
      </div>
      {navItems.map((item, i) => renderLink(item, i))}
      <div className="sidebar-footer">
        <UpdateNotice />
        {renderLink(CONNECTIONS_ITEM)}
        {renderLink(SETTINGS_ITEM)}
        <button onClick={logout} className="sidebar-nav-link sidebar-logout">
          <LogOut size={SIDEBAR_ICON_SIZE} />
          <span>Logout</span>
        </button>
      </div>
    </div>
  );
};

export default Sidebar;
