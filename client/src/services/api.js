import axios from "axios";

//this api intercepts both client requests and server's response//
//line 6-8 dynamically pull the base url, the server address//

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || "http://localhost:5000/api",
});

// Attach the JWT to every outgoing request, equivalent of AuthHeaderHandler.cs
api.interceptors.request.use((config) => {
  const token = localStorage.getItem("authToken");
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// If the token is invalid/expired, clear it and bounce to login,
// equivalent of the 401-handling in UploadTrash.razor
api.interceptors.response.use(
  (res) => res,
  (error) => {
    if (error.response?.status === 401) {
      localStorage.removeItem("authToken");
      const path = window.location.pathname;
      if (path !== "/login" && path !== "/admin/login") {
        window.location.href = path.startsWith("/admin") ? "/admin/login" : "/login";
      }
    }
    return Promise.reject(error);
  }
);

// Absolute URL for server-hosted files (e.g. uploaded report images). The server
// serves them from its root, so strip the trailing "/api" from the API base URL.
export function assetUrl(path) {
  const origin = api.defaults.baseURL.replace(/\/api\/?$/, "");
  return `${origin}${path}`;
}

export default api;
