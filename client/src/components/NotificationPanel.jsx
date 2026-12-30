import { useEffect, useState, useRef } from "react";
import { Link } from "react-router-dom";
import { io } from "socket.io-client";
import { getNotificationApi } from "./notificationApi";
import "./NotificationPanel.css";

export default function NotificationPanel({ accountKey }) {
  const [state, setState] = useState({ notifications: [], unreadCount: 0 });
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [live, setLive] = useState(false);
  const refreshRef = useRef(null);

  useEffect(() => {
    if (!accountKey) return;
    setState({ notifications: [], unreadCount: 0 });
    setError("");
    setLive(false);
    let alive = true;
    let latest = 0;
    let socket;
    let refreshTimer;
    let refresh;
    try {
      const { api, endpoint, socketUrl } = getNotificationApi();
      refresh = async () => {
        const requestId = ++latest;
        try {
          const { data } = await api.get(endpoint);
          if (alive && requestId === latest) {
            setState(data);
            setError("");
          }
        } catch (err) {
          if (alive && requestId === latest) setError("Could not load notifications. Please try again.");
        }
      };
      refreshRef.current = refresh;
      const onFocus = () => { if (document.visibilityState === "visible") refresh(); };
      // A short-lived ticket is retrieved through the existing authenticated API.
      // Fresh ticket for every reconnect. No JWT duplication in the component.
      socket = io(socketUrl, {
        autoConnect: false,
        auth: async callback => {
          try {
            const { data } = await api.post(`${endpoint}/socket-ticket`);
            if (alive) callback({ ticket: data.ticket });
          } catch {
            if (alive) callback({});
          }
        },
      });
      socket.on("connect", () => {
        if (alive) { setLive(true); refresh(); }
      });
      socket.on("notifications:changed", refresh);
      socket.on("disconnect", () => { if (alive) setLive(false); });
      socket.on("connect_error", () => { if (alive) setLive(false); });
      socket.connect();
      refresh();
      // Recovery for offline events, denied handshake or a dropped connection.
      // No regular REST polling while the live socket is connected.
      refreshTimer = setInterval(() => {
        if (alive && !socket.connected && document.visibilityState === "visible") {
          refresh();
          if (!socket.active) socket.connect();
        }
      }, 20_000);
      window.addEventListener("focus", onFocus);
      document.addEventListener("visibilitychange", onFocus);
      return () => {
        alive = false;
        refreshRef.current = null;
        clearInterval(refreshTimer);
        window.removeEventListener("focus", onFocus);
        document.removeEventListener("visibilitychange", onFocus);
        socket.removeAllListeners();
        socket.disconnect();
      };
    } catch {
      setError("Notification connection is not configured. Check notificationApi.js.");
      return () => { alive = false; refreshRef.current = null; socket?.disconnect(); };
    }
  }, [accountKey]);

  async function markRead(id) {
    if (busy) return;
    setBusy(true);
    try {
      const { api, endpoint } = getNotificationApi();
      await api.patch(id ? `${endpoint}/${id}/read` : `${endpoint}/read-all`);
      await refreshRef.current?.();
    } catch {
      setError("Could not update notifications. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  const { notifications, unreadCount } = state;
  return (
    <section className="swms-notifications" aria-label="Report notifications">
      <button
        className="swms-notifications-toggle"
        type="button"
        aria-expanded={open}
        onClick={() => { setOpen(!open); if (!open) refreshRef.current?.(); }}
      >
        <svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8">
          <path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4" strokeLinecap="round" strokeLinejoin="round"/>
        </svg>
        Notifications
        {unreadCount > 0 && <span className="swms-notifications-count" aria-label={`${unreadCount} unread`}>{unreadCount > 99 ? "99+" : unreadCount}</span>}
        <span className="swms-notifications-sr" role="status">{unreadCount} unread notifications</span>
      </button>
      {open && (
        <div className="swms-notifications-box">
          <div className="swms-notifications-heading">
            <div><strong>Recent notifications</strong><small>{live ? "Live updates" : "Updates when available"}</small></div>
            <button type="button" disabled={busy || !unreadCount} onClick={() => markRead(null)}>Mark all as read</button>
          </div>
          {error && <p role="alert" className="swms-notifications-error">{error} <button onClick={() => refreshRef.current?.()} type="button">Retry</button></p>}
          {!error && !notifications.length && <p className="swms-notifications-empty">You have no notifications yet.</p>}
          <ul className="swms-notifications-list">
            {notifications.map(n => (
              <li key={n._id} className={n.readAt ? "" : "swms-notifications-unread"}>
                <div className="swms-notifications-item">
                  <strong>{n.title}</strong>
                  {!n.readAt && <span className="swms-notifications-dot" aria-label="Unread" />}
                </div>
                <p>{n.message}</p>
                <small>{new Date(n.createdAt).toLocaleString()}</small>
                <div className="swms-notifications-actions">
                  <Link to="/my-reports">My reports</Link>
                  {!n.readAt && <button type="button" disabled={busy} onClick={() => markRead(n._id)}>Mark as read</button>}
                </div>
              </li>
            ))}
          </ul>
          {notifications.length === 50 && <small className="swms-notifications-empty">Showing latest 50 notifications.</small>}
        </div>
      )}
    </section>
  );
}
