import AsyncStorage from "@react-native-async-storage/async-storage";
import axios from "axios";

export const API_BASE_URL = "https://tixo-backend.onrender.com/api/v1";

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
          // Keep session graceful
        }
      }
    }
    return Promise.reject(error);
  }
);

export async function uploadFileToCloudinary(
  fileUri: string,
  mimeType: string,
  fileName: string,
  resourceType: "video" | "image",
  cloudName: string,
  uploadPreset: string
): Promise<string> {
  const form = new FormData();
  form.append("file", {
    uri: fileUri,
    type: mimeType || (resourceType === "video" ? "video/mp4" : "image/jpeg"),
    name: fileName || (resourceType === "video" ? "reel.mp4" : "avatar.jpg"),
  } as any);
  form.append("upload_preset", uploadPreset);

  const res = await fetch(`https://api.cloudinary.com/v1_1/${cloudName}/${resourceType}/upload`, {
    method: "POST",
    body: form,
  });
  const data = await res.json();
  if (!res.ok || !data.secure_url) {
    throw new Error(data?.error?.message || "Cloudinary upload failed");
  }
  return data.secure_url;
}

export const api = {
  requestOtp: (identifier: string, purpose: "register" | "login") =>
    apiClient.post("/accounts/otp/request/", { identifier, purpose }),
  register: (payload: { username: string; identifier: string; otp: string; password: string; full_name?: string }) =>
    apiClient.post("/accounts/register/", payload),
  login: (payload: { username_or_identifier: string; password?: string; otp?: string }) =>
    apiClient.post("/accounts/login/", payload),
  phoneQuickAuth: (phone: string, otp: string) =>
    apiClient.post("/accounts/phone-auth/", { phone, otp }),
  firebasePhoneAuth: (id_token: string) =>
    apiClient.post("/accounts/firebase-phone-auth/", { id_token }),
  getMe: () => apiClient.get("/accounts/me/"),
  updateMe: (payload: { full_name?: string; username?: string; bio?: string; avatar_url?: string }) =>
    apiClient.patch("/accounts/me/", payload),
  getPublicProfile: (username: string) => apiClient.get(`/accounts/users/${username}/`),
  getProfileReelsTab: (username: string, tab: "reels" | "liked" | "saved" = "reels") =>
    apiClient.get(`/accounts/users/${username}/reels/?tab=${tab}`),
  toggleFollow: (userId: string) => apiClient.post(`/accounts/users/${userId}/follow/`),
  getFollowers: (userId: string) => apiClient.get(`/accounts/users/${userId}/followers/`),
  getFollowing: (userId: string) => apiClient.get(`/accounts/users/${userId}/following/`),
  applyBlueTick: (payload: { category: string; document_type: string; document_number_masked: string; reason: string }) =>
    apiClient.post("/accounts/blue-tick/apply/", payload),
  getBlueTickStatus: () => apiClient.get("/accounts/blue-tick/status/"),
  registerFcm: (fcm_token: string) => apiClient.post("/accounts/devices/fcm/", { fcm_token, platform: "android" }),

  getFeed: (tab: "foryou" | "following" = "foryou", page = 1) =>
    apiClient.get(`/videos/feed/?tab=${tab}&page=${page}`),
  explore: (q = "", hashtag = "") =>
    apiClient.get(`/videos/explore/?q=${encodeURIComponent(q)}&hashtag=${encodeURIComponent(hashtag)}`),
  getUploadConfig: () => apiClient.get("/videos/upload-config/"),
  getMusicTracks: () => apiClient.get("/videos/music/"),
  searchMusic: (q = "", tab: "foryou" | "trending" | "saved" | "original" = "foryou") =>
    apiClient.get(`/videos/music/search/?q=${encodeURIComponent(q)}&tab=${tab}`),
  toggleSaveMusic: (track: {
    music_id?: string | null;
    external_id?: string;
    title?: string;
    artist?: string;
    cover_url?: string;
    audio_url?: string;
    duration_seconds?: number;
  }) => apiClient.post("/videos/music/save/", track),
  uploadVideo: (formData: FormData) =>
    apiClient.post("/videos/upload/", formData, { headers: { "Content-Type": "multipart/form-data" }, timeout: 120000 }),
  uploadVideoJson: (payload: {
    video_url: string;
    thumbnail_url?: string;
    duration_seconds?: number;
    filter_name?: string;
    location?: string;
    mute_original_audio?: boolean;
    caption?: string;
    hashtags?: string[];
    music_id?: string | null;
    external_music?: any;
    visibility?: "public" | "followers" | "private";
    allow_comments?: boolean;
  }) => apiClient.post("/videos/upload/", payload),
  toggleLike: (videoId: string) => apiClient.post(`/videos/${videoId}/like/`),
  toggleSave: (videoId: string) => apiClient.post(`/videos/${videoId}/save/`),
  toggleRepost: (videoId: string) => apiClient.post(`/videos/${videoId}/repost/`),
  deleteVideo: (videoId: string) => apiClient.delete(`/videos/${videoId}/`),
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
  createRazorpayOrder: (payload: { package_id?: string; coins?: number }) =>
    apiClient.post("/wallet/razorpay/create-order/", payload),
  getRazorpayOrderStatus: (orderId: string) =>
    apiClient.get(`/wallet/razorpay/status/${orderId}/`),
  getWithdrawals: () => apiClient.get("/wallet/withdrawals/"),
  giftCoins: (payload: { receiver_id: string; coins: number; video_id?: string; livestream_id?: string; message?: string }) =>
    apiClient.post("/wallet/gift/", payload),
  getTransactions: () => apiClient.get("/wallet/transactions/"),
  requestWithdrawal: (payload: { coins: number; upi_id: string }) => apiClient.post("/wallet/withdrawals/", payload),
  getCreatorAnalytics: () => apiClient.get("/wallet/analytics/"),

  getChatRooms: () => apiClient.get("/messaging/rooms/"),
  createChatRoom: (participant_ids: string[], is_group = false, name = "") =>
    apiClient.post("/messaging/rooms/", { participant_ids, is_group, name }),
  getOrCreateDM: (userId: string) => apiClient.post(`/messaging/dm/${userId}/`),
  searchMessageUsers: (q = "") => apiClient.get(`/messaging/users/?q=${encodeURIComponent(q)}`),
  getRoomMessages: (roomId: string) => apiClient.get(`/messaging/rooms/${roomId}/messages/`),
  sendMessage: (roomId: string, text: string) => apiClient.post(`/messaging/rooms/${roomId}/messages/`, { text }),
  getNotifications: () => apiClient.get("/messaging/notifications/"),
  markNotificationsRead: () => apiClient.post("/messaging/notifications/read-all/"),

  getActiveLiveStreams: () => apiClient.get("/livestream/active/"),
  startLiveStream: (title: string) => apiClient.post("/livestream/start/", { title }),
  endLiveStream: (streamId: string) => apiClient.post(`/livestream/${streamId}/end/`),
  joinLiveStream: (streamId: string) => apiClient.post(`/livestream/${streamId}/join/`),
  getLiveComments: (streamId: string) => apiClient.get(`/livestream/${streamId}/comments/`),
  addLiveComment: (streamId: string, text: string) => apiClient.post(`/livestream/${streamId}/comments/`, { text }),
};
