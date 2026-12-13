import axios from "axios";

const API_BASE = process.env.REACT_APP_API_URL || "http://localhost:8000/api/v1";

const client = axios.create({ baseURL: API_BASE });

client.interceptors.request.use((config) => {
  const token = localStorage.getItem("admin_access_token");
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

export const adminApi = {
  login: (username_or_identifier, password) =>
    client.post("/accounts/login/", { username_or_identifier, password }),
  getAnalytics: () => client.get("/admin-api/analytics/"),
  getUsers: (q = "") => client.get(`/admin-api/users/?q=${encodeURIComponent(q)}`),
  userAction: (userId, action, reason = "") =>
    client.post(`/admin-api/users/${userId}/action/`, { action, reason }),
  sendNotification: (payload) => client.post("/admin-api/notifications/send/", payload),
  getModerationQueue: (status = "human_review") =>
    client.get(`/admin-api/moderation/queue/?status=${status}`),
  decideModeration: (videoId, decision, notes = "") =>
    client.post(`/admin-api/moderation/${videoId}/decide/`, { decision, notes }),
  getModerationLogs: () => client.get("/admin-api/moderation/logs/"),
  getAppeals: () => client.get("/admin-api/appeals/?status=pending"),
  decideAppeal: (appealId, decision, admin_response = "") =>
    client.post(`/admin-api/appeals/${appealId}/decide/`, { decision, admin_response }),
  getBlueTickRequests: () => client.get("/admin-api/blue-tick/?status=pending"),
  decideBlueTick: (reqId, decision, admin_notes = "") =>
    client.post(`/admin-api/blue-tick/${reqId}/decide/`, { decision, admin_notes }),
  getReports: () => client.get("/admin-api/reports/"),
  resolveReport: (reportId, status = "resolved") =>
    client.post(`/admin-api/reports/${reportId}/resolve/`, { status }),
  getVideos: () => client.get("/admin-api/videos/"),
  getWithdrawals: (status = "") =>
    client.get(`/admin-api/withdrawals/${status ? `?status=${status}` : ""}`),
  decideWithdrawal: (reqId, decision, admin_notes = "") =>
    client.post(`/admin-api/withdrawals/${reqId}/decide/`, { decision, admin_notes }),
  getSettings: () => client.get("/admin-api/settings/"),
  updateSettings: (payload) => client.patch("/admin-api/settings/", payload),
};
