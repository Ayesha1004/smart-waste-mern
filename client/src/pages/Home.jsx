import { Link } from "react-router-dom";
import NotificationPanel from "../components/NotificationPanel";
import { useAuth } from "../context/AuthContext";

const ACTIONS = [
  { to: "/upload", title: "Report trash", text: "Snap a photo and pin the location.", tone: "green" },
  { to: "/my-reports", title: "My reports", text: "Track the status of your submissions.", tone: "blue" },
  { to: "/profile", title: "Profile", text: "Update your details and password.", tone: "amber" },
];

export default function Home() {
  const { user } = useAuth();
  const firstName = user?.fullName?.split(" ")[0];

  return (
    <div className="page">
      {user && <NotificationPanel key={user._id || user.id || user.email} accountKey={user._id || user.id || user.email || user.fullName} />}
      <section className="hero">
        <div className="hero-eyebrow">Smart Waste Management</div>
        <h2>Hello, {firstName}</h2>
        <p>Spot waste in your neighbourhood and help keep it clean.</p>
        <Link to="/upload" className="hero-cta">Report trash now</Link>
      </section>

      <div className="action-grid">
        {ACTIONS.map((a) => (
          <Link key={a.to} to={a.to} className={`action-card action-card--${a.tone}`}>
            <h3>{a.title}</h3>
            <p>{a.text}</p>
          </Link>
        ))}
      </div>
    </div>
  );
}
