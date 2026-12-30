import api from "../services/api";

// Keep the same backend address and auth interceptor as the existing app.
// VITE_API_URL already contains /api in both the web and emulator builds.
export function getNotificationApi() {
  const base = new URL(api.defaults.baseURL, window.location.origin);
  const endpoint = base.pathname.replace(/\/$/, "").endsWith("/api")
    ? "/notifications"
    : "/api/notifications";
  const socketUrl = import.meta.env.VITE_NOTIFICATION_SOCKET_URL || base.origin;
  return { api, endpoint, socketUrl };
}
