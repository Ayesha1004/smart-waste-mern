import { NavLink, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

const icon = (d) => (
  <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {d}
  </svg>
);

const ICONS = {
  home: icon(<><path d="M3 11l9-8 9 8" /><path d="M5 10v10h14V10" /></>),
  upload: icon(<><path d="M12 16V4" /><path d="M7 9l5-5 5 5" /><path d="M5 20h14" /></>),
  reports: icon(<><rect x="5" y="3" width="14" height="18" rx="2" /><path d="M9 8h6M9 12h6M9 16h4" /></>),
  profile: icon(<><circle cx="12" cy="8" r="4" /><path d="M4 21c0-4 4-6 8-6s8 2 8 6" /></>),
  dashboard: icon(<><rect x="3" y="3" width="7" height="9" rx="1" /><rect x="14" y="3" width="7" height="5" rx="1" /><rect x="14" y="12" width="7" height="9" rx="1" /><rect x="3" y="16" width="7" height="5" rx="1" /></>),
  routes: icon(<><circle cx="6" cy="19" r="2" /><circle cx="18" cy="5" r="2" /><path d="M8 19h6a4 4 0 000-8h-4a4 4 0 010-8h6" /></>),
  users: icon(<><circle cx="9" cy="8" r="3.5" /><path d="M2 20c0-3.5 3-5.5 7-5.5s7 2 7 5.5" /><path d="M16 4.5a3.5 3.5 0 010 7M18 15c2.5.5 4 2 4 5" /></>),
};

const USER_LINKS = [
  { to: "/", label: "Home", icon: "home", end: true },
  { to: "/upload", label: "Report", icon: "upload" },
  { to: "/my-reports", label: "My Reports", icon: "reports" },
  { to: "/profile", label: "Profile", icon: "profile" },
];

const ADMIN_LINKS = [
  { to: "/admin", label: "Dashboard", icon: "dashboard", end: true },
  { to: "/admin/reports", label: "Reports", icon: "reports" },
  { to: "/admin/routes", label: "Routes", icon: "routes" },
  { to: "/admin/users", label: "Users", icon: "users" },
  { to: "/profile", label: "Profile", icon: "profile" },
];

export default function Navbar() {
  const { isAuthenticated, role, logout, user } = useAuth();
  const navigate = useNavigate();

  function handleLogout() {
    const wasAdmin = role === "admin";
    logout();
    navigate(wasAdmin ? "/admin/login" : "/login");
  }

  if (!isAuthenticated) return null; // Login/Register pages render without a navbar

  const links = role === "admin" ? ADMIN_LINKS : USER_LINKS;
  const linkClass = ({ isActive }) => (isActive ? "active" : undefined);

  return (
    <>
      <nav className="navbar">
        <div className="navbar-brand">
          <span className="brand-mark">♻</span> SWMS
        </div>

        <div className="navbar-links">
          {links.map((l) => (
            <NavLink key={l.to} to={l.to} end={l.end} className={linkClass}>
              {l.label}
            </NavLink>
          ))}
        </div>

        <div className="navbar-user">
          <span className="navbar-name">{user?.fullName}</span>
          <span className={`role-tag role-tag--${role}`}>{role}</span>
          <button onClick={handleLogout}>Logout</button>
        </div>
      </nav>

      <nav className="bottom-nav" aria-label="Primary">
        {links.map((l) => (
          <NavLink key={l.to} to={l.to} end={l.end} className={linkClass}>
            {ICONS[l.icon]}
            <span>{l.label}</span>
          </NavLink>
        ))}
      </nav>
    </>
  );
}
