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
  googleAuth: (id_token: string) =>
    apiClient.post("/accounts/google-auth/", { id_token }),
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
  addComment: (videoId: string, text: string, parent?: string) => apiClient.post(`/videos/${videoId}/comments/`, { text, parent }),
  toggleCommentLike: (commentId: string) => apiClient.post(`/videos/comments/${commentId}/like/`),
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
  sendMessage: (roomId: string, text: string, msg_type = "text", payload?: Record<string, any>) =>
    apiClient.post(`/messaging/rooms/${roomId}/messages/`, { text, msg_type, payload }),
  togglePinRoom: (roomId: string) => apiClient.post(`/messaging/rooms/${roomId}/pin/`),
  setRoomWallpaper: (roomId: string, wallpaper: string) =>
    apiClient.post(`/messaging/rooms/${roomId}/wallpaper/`, { wallpaper }),
  setRoomDisappearing: (roomId: string, disappear_seconds: number) =>
    apiClient.post(`/messaging/rooms/${roomId}/disappearing/`, { disappear_seconds }),
  setRoomTyping: (roomId: string, is_typing: boolean) =>
    apiClient.post(`/messaging/rooms/${roomId}/typing/`, { is_typing }),
  handleRoomRequest: (roomId: string, action: "accept" | "decline") =>
    apiClient.post(`/messaging/rooms/${roomId}/request-action/`, { action }),
  roomVoiceCall: (roomId: string, action: "start" | "join" | "leave" | "end") =>
    apiClient.post(`/messaging/rooms/${roomId}/call/`, { action }),
  sendChatGift: (roomId: string, coins: number, gift_name: string) =>
    apiClient.post(`/messaging/rooms/${roomId}/gift/`, { coins, gift_name }),
  reactToMessage: (msgId: string, reaction: string) =>
    apiClient.post(`/messaging/messages/${msgId}/react/`, { reaction }),
  getNotifications: () => apiClient.get("/messaging/notifications/"),
  markNotificationsRead: () => apiClient.post("/messaging/notifications/read-all/"),

  getActiveLiveStreams: () => apiClient.get("/livestream/active/"),
  getLiveRanking: () => apiClient.get("/livestream/ranking/"),
  startLiveStream: (title: string, beauty_filter = "natural") =>
    apiClient.post("/livestream/start/", { title, beauty_filter }),
  endLiveStream: (streamId: string) => apiClient.post(`/livestream/${streamId}/end/`),
  joinLiveStream: (streamId: string) => apiClient.post(`/livestream/${streamId}/join/`),
  getLiveComments: (streamId: string) => apiClient.get(`/livestream/${streamId}/comments/`),
  addLiveComment: (streamId: string, text: string) => apiClient.post(`/livestream/${streamId}/comments/`, { text }),
  toggleLivePK: (streamId: string, action: "start" | "end", opponent_username = "") =>
    apiClient.post(`/livestream/${streamId}/pk/`, { action, opponent_username }),
  manageLiveGuest: (streamId: string, action: "join" | "leave" | "remove" | "toggle_mute", user_id?: string) =>
    apiClient.post(`/livestream/${streamId}/guests/`, { action, user_id }),
  sendLiveVirtualGift: (streamId: string, gift_key: string, side: "host" | "opponent" = "host") =>
    apiClient.post(`/livestream/${streamId}/gift/`, { gift_key, side }),
  moderateLive: (streamId: string, action: string, payload: { comment_id?: string; user_id?: string }) =>
    apiClient.post(`/livestream/${streamId}/moderate/`, { action, ...payload }),
  setLiveBeautyFilter: (streamId: string, beauty_filter: string) =>
    apiClient.post(`/livestream/${streamId}/filter/`, { beauty_filter }),

  toggleBlockUser: (userId: string, reason = "") =>
    apiClient.post(`/accounts/users/${userId}/block/`, { reason }),
  getBlockedUsers: () => apiClient.get("/accounts/blocked/"),
  askSupportAI: (message: string) => apiClient.post("/accounts/support-ai/", { message }),
  pingVideoView: (videoId: string, location = "") =>
    apiClient.post(`/videos/${videoId}/view/`, { location }),

  // Stories
  getStoriesFeed: () => apiClient.get("/stories/feed/"),
  createStory: (payload: any, isMultipart = false) =>
    isMultipart
      ? apiClient.post("/stories/create/", payload, { headers: { "Content-Type": "multipart/form-data" } })
      : apiClient.post("/stories/create/", payload),
  getUserStories: (userId: string) => apiClient.get(`/stories/user/${userId}/`),
  markStoryViewed: (storyId: string) => apiClient.post(`/stories/${storyId}/view/`),
  toggleStoryLike: (storyId: string) => apiClient.post(`/stories/${storyId}/like/`),
  reactToStory: (storyId: string, emoji: string) => apiClient.post(`/stories/${storyId}/react/`, { emoji }),
  replyToStory: (storyId: string, text: string) => apiClient.post(`/stories/${storyId}/reply/`, { text }),
  deleteStory: (storyId: string) => apiClient.delete(`/stories/${storyId}/`),
  getStoryViewers: (storyId: string) => apiClient.get(`/stories/${storyId}/viewers/`),
  archiveStory: (storyId: string) => apiClient.post(`/stories/${storyId}/archive/`),
  getStoryHighlights: (userId?: string) =>
    apiClient.get(userId ? `/stories/highlights/?user_id=${userId}` : "/stories/highlights/"),
  createStoryHighlight: (payload: { name: string; story_ids: string[]; cover_url?: string }) =>
    apiClient.post("/stories/highlights/create/", payload),
  updateStoryPrivacy: (payload: any) => apiClient.put("/stories/privacy/", payload),
};
