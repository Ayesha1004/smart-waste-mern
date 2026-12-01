import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

export default function Navbar() {
  const { isAuthenticated, role, logout, user } = useAuth();
  const navigate = useNavigate();

  function handleLogout() {
    const wasAdmin = role === "admin";
    logout();
    navigate(wasAdmin ? "/admin/login" : "/login");
  }

  if (!isAuthenticated) return null; // Login/Register pages render without a navbar

  return (
    <nav className="navbar">
      <div className="navbar-brand">SWMS</div>

      <div className="navbar-links">
        <Link to="/">Home</Link>
        <Link to="/profile">Profile</Link>
        <Link to="/upload">Upload Report</Link>
        <Link to="/my-reports">My Reports</Link>

        {role === "admin" && (
          <>
            <span className="navbar-divider">|</span>
            <Link to="/admin/users">Manage Users</Link>
            <Link to="/admin">Dashboard</Link>
            <Link to="/admin/routes">Manage Routes</Link>
          </>
        )}
        {role === "admin" && (
          <>
            <span className="navbar-divider">|</span>
            <Link to="/admin/reports">Manage Reports</Link>
          </>
)}
      </div>

      <div className="navbar-user">
        <span>{user?.fullName}</span>
        <span className={`role-tag role-tag--${role}`}>{role}</span>
        <button onClick={handleLogout}>Logout</button>
      </div>
    </nav>
  );
}
