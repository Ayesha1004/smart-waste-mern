import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import api from "../../services/api";

const REPORT_STATUSES = ["Pending", "InProgress", "Completed"];
const ROUTE_STATUSES = ["Pending", "InProgress", "Completed", "Archived"];

function timeAgo(iso) {
  const seconds = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (seconds < 60) return "just now";
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d ago`;
  return new Date(iso).toLocaleDateString();
}

function StatusBreakdown({ total, byStatus, statuses }) {
  return (
    <ul className="stat-breakdown">
      {statuses.map((s) => {
        const count = byStatus?.[s] ?? 0;
        const pct = total > 0 ? (count / total) * 100 : 0;
        return (
          <li key={s}>
            <div className="stat-breakdown-row">
              <span className={`status-badge status-badge--${s.toLowerCase()}`}>{s}</span>
              <span className="stat-breakdown-count">{count}</span>
            </div>
            <div className="stat-bar">
              <div className={`stat-bar-fill stat-bar-fill--${s.toLowerCase()}`} style={{ width: `${pct}%` }} />
            </div>
          </li>
        );
      })}
    </ul>
  );
}

export default function AdminDashboard() {
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  async function loadStats() {
    setLoading(true);
    try {
      const res = await api.get("/admin/dashboard-stats");
      setStats(res.data);
      setError(null);
    } catch (err) {
      setError(err.response?.data?.message || "Failed to load dashboard");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadStats();
  }, []);

  return (
    <div className="page page--wide">
      <div className="page-header page-header--row">
        <div>
          <h2>Admin Dashboard</h2>
          <p>State of the whole system at a glance</p>
        </div>
        <button onClick={loadStats} disabled={loading} className="btn-primary">
          {loading ? "Refreshing..." : "Refresh"}
        </button>
      </div>

      {error && <div className="alert-error">{error}</div>}

      {loading && !stats ? (
        <p className="page-loading">Loading...</p>
      ) : (
        stats && (
          <>
            <div className="stat-grid">
              <Link to="/admin/users" className="stat-card">
                <div className="stat-card-label">Total users</div>
                <div className="stat-card-value">{stats.users.total}</div>
                <div className="stat-card-link">Manage users →</div>
              </Link>

              <Link to="/admin/reports" className="stat-card">
                <div className="stat-card-label">Reports</div>
                <div className="stat-card-value">{stats.reports.total}</div>
                <StatusBreakdown
                  total={stats.reports.total}
                  byStatus={stats.reports.byStatus}
                  statuses={REPORT_STATUSES}
                />
              </Link>

              <Link to="/admin/routes" className="stat-card">
                <div className="stat-card-label">Routes</div>
                <div className="stat-card-value">{stats.routes.total}</div>
                <StatusBreakdown
                  total={stats.routes.total}
                  byStatus={stats.routes.byStatus}
                  statuses={ROUTE_STATUSES}
                />
              </Link>
            </div>

            <h3 className="section-title">Recent activity</h3>
            {stats.recentActivity.length === 0 ? (
              <p className="hint-text">No activity yet.</p>
            ) : (
              <ul className="activity-feed">
                {stats.recentActivity.map((item) => (
                  <li key={`${item.type}-${item.id}`} className="activity-item">
                    <span className={`activity-type activity-type--${item.type}`}>{item.type}</span>
                    <span className="activity-summary">{item.summary}</span>
                    <span className={`status-badge status-badge--${item.status.toLowerCase()}`}>
                      {item.status}
                    </span>
                    <time className="activity-time" dateTime={item.timestamp} title={new Date(item.timestamp).toLocaleString()}>
                      {timeAgo(item.timestamp)}
                    </time>
                  </li>
                ))}
              </ul>
            )}
          </>
        )
      )}
    </div>
  );
}