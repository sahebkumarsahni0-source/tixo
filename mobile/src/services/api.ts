import AsyncStorage from "@react-native-async-storage/async-storage";
import axios from "axios";

// Android Emulator uses localhost to reach host localhost:8000
export const API_BASE_URL = "http://localhost:8000/api/v1";

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 30000,
});

apiClient.interceptors.request.use(async (config) => {
  const token = await AsyncStorage.getItem("access_token");
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// Silent token refresh on 401 so user is never auto-logged out
apiClient.interceptors.response.use(
  (response) => response,
  async (error) => {
    const original = error.config;
    if (error.response?.status === 401 && !original?._retry) {
      const refresh = await AsyncStorage.getItem("refresh_token");
      if (refresh) {
        original._retry = true;
        try {
          const res = await axios.post(`${API_BASE_URL}/accounts/token/refresh/`, { refresh });
          await AsyncStorage.setItem("access_token", res.data.access);
          if (res.data.refresh) {
            await AsyncStorage.setItem("refresh_token", res.data.refresh);
          }
          original.headers.Authorization = `Bearer ${res.data.access}`;
          return apiClient(original);
        } catch {
          // Keep guest/session graceful without wiping user data
        }
      }
    }
    return Promise.reject(error);
  }
);

export const api = {
  requestOtp: (identifier: string, purpose: "register" | "login") =>
    apiClient.post("/accounts/otp/request/", { identifier, purpose }),
  register: (payload: { username: string; identifier: string; otp: string; password: string; full_name?: string }) =>
    apiClient.post("/accounts/register/", payload),
  login: (payload: { username_or_identifier: string; password?: string; otp?: string }) =>
    apiClient.post("/accounts/login/", payload),
  phoneQuickAuth: (phone: string, otp: string) =>
    apiClient.post("/accounts/phone-auth/", { phone, otp }),
  getMe: () => apiClient.get("/accounts/me/"),
  updateMe: (payload: { full_name?: string; bio?: string }) => apiClient.patch("/accounts/me/", payload),
  getPublicProfile: (username: string) => apiClient.get(`/accounts/users/${username}/`),
  getProfileReelsTab: (username: string, tab: "reels" | "liked" | "saved" = "reels") =>
    apiClient.get(`/accounts/users/${username}/reels/?tab=${tab}`),
  toggleFollow: (userId: string) => apiClient.post(`/accounts/users/${userId}/follow/`),
  applyBlueTick: (payload: { category: string; document_type: string; document_number_masked: string; reason: string }) =>
    apiClient.post("/accounts/blue-tick/apply/", payload),
  getBlueTickStatus: () => apiClient.get("/accounts/blue-tick/status/"),
  registerFcm: (fcm_token: string) => apiClient.post("/accounts/devices/fcm/", { fcm_token, platform: "android" }),

  getFeed: (tab: "foryou" | "following" = "foryou", page = 1) =>
    apiClient.get(`/videos/feed/?tab=${tab}&page=${page}`),
  explore: (q = "", hashtag = "") =>
    apiClient.get(`/videos/explore/?q=${encodeURIComponent(q)}&hashtag=${encodeURIComponent(hashtag)}`),
  getMusicTracks: () => apiClient.get("/videos/music/"),
  uploadVideo: (formData: FormData) =>
    apiClient.post("/videos/upload/", formData, { headers: { "Content-Type": "multipart/form-data" } }),
  toggleLike: (videoId: string) => apiClient.post(`/videos/${videoId}/like/`),
  toggleSave: (videoId: string) => apiClient.post(`/videos/${videoId}/save/`),
  shareVideo: (videoId: string) => apiClient.post(`/videos/${videoId}/share/`),
  getComments: (videoId: string) => apiClient.get(`/videos/${videoId}/comments/`),
  addComment: (videoId: string, text: string) => apiClient.post(`/videos/${videoId}/comments/`, { text }),
  reportContent: (payload: { target_type: string; target_id: string; reason: string }) =>
    apiClient.post("/videos/reports/", payload),

  getMyModeration: () => apiClient.get("/moderation/my-videos/"),
  submitAppeal: (video: string, reason: string) => apiClient.post("/moderation/appeals/", { video, reason }),

  getWallet: () => apiClient.get("/wallet/"),
  getCoinPackages: () => apiClient.get("/wallet/packages/"),
  purchaseCoins: (payload: { package_id?: string; coins?: number }) => apiClient.post("/wallet/purchase/", payload),
  giftCoins: (payload: { receiver_id: string; coins: number; video_id?: string; livestream_id?: string; message?: string }) =>
    apiClient.post("/wallet/gift/", payload),
  getTransactions: () => apiClient.get("/wallet/transactions/"),
  requestWithdrawal: (payload: { coins: number; upi_id: string }) => apiClient.post("/wallet/withdrawals/", payload),
  getCreatorAnalytics: () => apiClient.get("/wallet/analytics/"),

  getChatRooms: () => apiClient.get("/messaging/rooms/"),
  createChatRoom: (participant_ids: string[], is_group = false, name = "") =>
    apiClient.post("/messaging/rooms/", { participant_ids, is_group, name }),
  getRoomMessages: (roomId: string) => apiClient.get(`/messaging/rooms/${roomId}/messages/`),
  sendMessage: (roomId: string, text: string) => apiClient.post(`/messaging/rooms/${roomId}/messages/`, { text }),
  getNotifications: () => apiClient.get("/messaging/notifications/"),
  markNotificationsRead: () => apiClient.post("/messaging/notifications/read-all/"),

  getActiveLiveStreams: () => apiClient.get("/livestream/active/"),
  startLiveStream: (title: string) => apiClient.post("/livestream/start/", { title }),
  endLiveStream: (streamId: string) => apiClient.post(`/livestream/${streamId}/end/`),
};
