import { useIsFocused, useNavigation } from "@react-navigation/native";
import React, { useState } from "react";
import {
  Alert,
  Dimensions,
  Image,
  Linking,
  Modal,
  Share,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import Video from "react-native-video";
import { useAuth } from "../../App";
import { api, API_BASE_URL } from "../services/api";
import { BlueTickBadge } from "./BlueTickBadge";
import { TixoIcon } from "./TixoIcon";

const { height, width } = Dimensions.get("window");

interface Props {
  item: any;
  isActive: boolean;
  currentUserId?: string;
  onRefresh?: () => void;
}

const FILTER_TINTS: Record<string, string> = {
  normal: "transparent",
  warm: "rgba(245, 158, 11, 0.14)",
  cool: "rgba(59, 130, 246, 0.14)",
  vivid: "rgba(236, 72, 153, 0.12)",
  bw: "rgba(15, 23, 42, 0.35)",
};

export const VideoCard: React.FC<Props> = ({ item, isActive, currentUserId, onRefresh }) => {
  const nav = useNavigation<any>();
  const isFocused = useIsFocused();
  const shouldPlay = isActive && isFocused;
  const { isAuthed, openPhoneLogin } = useAuth();
  const [liked, setLiked] = useState(!!item.is_liked);
  const [likesCount, setLikesCount] = useState(item.likes_count || 0);
  const [reposted, setReposted] = useState(!!item.is_reposted);
  const [repostsCount, setRepostsCount] = useState(item.reposts_count || 0);
  const [saved, setSaved] = useState(!!item.is_saved);
  const [following, setFollowing] = useState(!!item.creator?.is_following);
  const [captionExpanded, setCaptionExpanded] = useState(false);
  const [giftOpen, setGiftOpen] = useState(false);
  const [giftCoins, setGiftCoins] = useState("10");
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [comments, setComments] = useState<any[]>([]);
  const [newComment, setNewComment] = useState("");
  const [moreOpen, setMoreOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [sharesCount, setSharesCount] = useState(item.shares_count || 0);

  const hostBase = API_BASE_URL.replace("/api/v1", "");
  const isOwnReel = !!currentUserId && currentUserId === item.creator?.id;
  const musicAudioUri = item.music?.audio_stream_url || item.music?.audio_url || "";
  const handleUseAudio = () => {
    if (!item.music) return;
    if (!isAuthed) return openPhoneLogin();
    nav.navigate("Upload", { preselectedMusic: item.music });
  };
  const rawVideoUri = item.playback_url?.startsWith("http")
    ? item.playback_url
    : `${hostBase}${item.playback_url || ""}`;
  const videoUri = rawVideoUri.includes("res.cloudinary.com") && rawVideoUri.includes("/video/upload/") && !rawVideoUri.includes("q_auto")
    ? rawVideoUri.replace("/video/upload/", "/video/upload/q_auto,vc_auto/")
    : rawVideoUri;
  const posterUri = item.thumbnail
    ? (item.thumbnail.startsWith("http") ? item.thumbnail : `${hostBase}${item.thumbnail}`)
    : (rawVideoUri.includes("res.cloudinary.com") ? rawVideoUri.replace(/\.(mp4|mov|webm|mkv)(\?.*)?$/i, ".jpg") : "");
  const avatarUri = item.creator?.avatar?.startsWith("http")
    ? item.creator.avatar
    : item.creator?.avatar
      ? `${hostBase}${item.creator.avatar}`
      : "";

  const handleLike = async () => {
    if (!isAuthed) return openPhoneLogin();
    const res = await api.toggleLike(item.id);
    setLiked(res.data.liked);
    setLikesCount((c: number) => (res.data.liked ? c + 1 : Math.max(0, c - 1)));
  };

  const handleRepost = async () => {
    if (!isAuthed) return openPhoneLogin();
    const res = await api.toggleRepost(item.id);
    setReposted(res.data.reposted);
    setRepostsCount((c: number) => (res.data.reposted ? c + 1 : Math.max(0, c - 1)));
  };

  const handleSave = async () => {
    if (!isAuthed) return openPhoneLogin();
    const res = await api.toggleSave(item.id);
    setSaved(res.data.saved);
    setMoreOpen(false);
  };

  const handleFollow = async () => {
    if (!isAuthed) return openPhoneLogin();
    const res = await api.toggleFollow(item.creator.id);
    setFollowing(res.data.following);
  };

  const handleGift = async () => {
    if (!isAuthed) return openPhoneLogin();
    const coins = parseInt(giftCoins, 10);
    if (!coins || coins < 1) return Alert.alert("Invalid", "Enter at least 1 Coin (₹1.00)");
    try {
      await api.giftCoins({ receiver_id: item.creator.id, coins, video_id: item.id, message: "Loved your reel!" });
      setGiftOpen(false);
      Alert.alert("Gift Sent!", `Sent ${coins} Coins (₹${coins}.00) to @${item.creator.username}`);
    } catch (e: any) {
      Alert.alert("Gift Failed", e.response?.data?.detail || "Insufficient coins");
    }
  };

  const openComments = async () => {
    setCommentsOpen(true);
    try {
      const res = await api.getComments(item.id);
      setComments(res.data.results || res.data || []);
    } catch {}
  };

  const postComment = async () => {
    if (!isAuthed) {
      setCommentsOpen(false);
      return openPhoneLogin();
    }
    if (!newComment.trim()) return;
    try {
      const res = await api.addComment(item.id, newComment.trim());
      setComments([res.data, ...comments]);
      setNewComment("");
    } catch (e: any) {
      Alert.alert("Blocked", e.response?.data?.detail || "Could not post comment");
    }
  };

  const getWatermarkedUrl = () => {
    const uname = (item.creator?.username || "tixo").replace(/\//g, "");
    if (videoUri && videoUri.includes("res.cloudinary.com") && videoUri.includes("/video/upload/")) {
      const label = encodeURIComponent(`TIXO @${uname}`);
      const transform = `fl_attachment:tixo_${uname}/l_text:Arial_30_bold:${label},co_white,b_rgb:00000090/fl_layer_apply,g_south_east,x_24,y_36`;
      return videoUri.replace("/video/upload/", `/video/upload/${transform}/`);
    }
    return videoUri;
  };

  const handleShareAnywhere = async () => {
    try {
      const res = await api.shareVideo(item.id);
      setSharesCount((c: number) => c + 1);
      const url = res.data?.watermark_url || getWatermarkedUrl();
      setShareOpen(false);
      await Share.share({
        message: `Watch @${item.creator?.username || "creator"} on Tixo!\n${url}`,
        url,
      });
    } catch {
      const url = getWatermarkedUrl();
      setShareOpen(false);
      await Share.share({
        message: `Watch @${item.creator?.username || "creator"} on Tixo!\n${url}`,
      });
    }
  };

  const handleDownloadWatermarked = async () => {
    try {
      const res = await api.shareVideo(item.id);
      setSharesCount((c: number) => c + 1);
      const url = res.data?.watermark_url || getWatermarkedUrl();
      setShareOpen(false);
      setMoreOpen(false);
      if (url) {
        await Linking.openURL(url);
      } else {
        Alert.alert("Unavailable", "Video download link not available.");
      }
    } catch {
      const url = getWatermarkedUrl();
      setShareOpen(false);
      setMoreOpen(false);
      if (url) Linking.openURL(url);
    }
  };

  const handleReport = async () => {
    if (!isAuthed) return openPhoneLogin();
    try {
      await api.reportContent({ target_type: "video", target_id: item.id, reason: "Inappropriate content" });
      setMoreOpen(false);
      Alert.alert("Reported", "Thank you. Our safety team will review this reel.");
    } catch {}
  };

  const filterOverlay = FILTER_TINTS[item.filter_name || "normal"] || "transparent";

  return (
    <View style={styles.container}>
      {videoUri ? (
        <Video
          source={{ uri: videoUri }}
          style={styles.video}
          resizeMode="cover"
          poster={posterUri || undefined}
          posterResizeMode="cover"
          repeat
          paused={!shouldPlay}
          muted={!!item.mute_original_audio}
          mixWithOthers="mix"
          automaticallyWaitsToMinimizeStalling
          bufferConfig={{
            minBufferMs: 1500,
            maxBufferMs: 5000,
            bufferForPlaybackMs: 500,
            bufferForPlaybackAfterRebufferMs: 1000,
          }}
        />
      ) : null}
      {musicAudioUri ? (
        <Video
          source={{ uri: musicAudioUri }}
          style={{ width: 0, height: 0 }}
          repeat
          paused={!shouldPlay}
          mixWithOthers="mix"
          ignoreSilentSwitch="ignore"
        />
      ) : null}
      {filterOverlay !== "transparent" && (
        <View pointerEvents="none" style={[StyleSheet.absoluteFillObject, { backgroundColor: filterOverlay }]} />
      )}

      {/* Bottom Left Creator + Caption + Song Pill */}
      <View style={styles.overlayBottom}>
        <View style={styles.creatorRow}>
          <View style={styles.avatarGradientRing}>
            {avatarUri ? (
              <Image source={{ uri: avatarUri }} style={styles.smallAvatar} />
            ) : (
              <View style={[styles.smallAvatar, styles.avatarFallback]}>
                <Text style={styles.avatarInitial}>
                  {(item.creator?.username?.[0] || "T").toUpperCase()}
                </Text>
              </View>
            )}
          </View>
          <Text style={styles.username} numberOfLines={1}>
            {item.creator?.username || "creator"}
          </Text>
          <BlueTickBadge visible={item.creator?.is_verified_blue_tick} tier={item.creator?.verification_tier} />
          {!isOwnReel ? (
            <TouchableOpacity
              onPress={handleFollow}
              style={[styles.followBtn, following && styles.followingBtn]}
            >
              <Text style={styles.followText}>{following ? "Following" : "Follow"}</Text>
            </TouchableOpacity>
          ) : null}
        </View>

        {!!item.caption && (
          <TouchableOpacity activeOpacity={0.85} onPress={() => setCaptionExpanded((v) => !v)}>
            <Text style={styles.caption} numberOfLines={captionExpanded ? 6 : 2}>
              {item.caption}
              {!captionExpanded && item.caption.length > 55 ? " ... more" : ""}
            </Text>
          </TouchableOpacity>
        )}

        {item.music && (
          <TouchableOpacity onPress={handleUseAudio} activeOpacity={0.8} style={styles.musicPill}>
            <TixoIcon name="music" size={13} color="#fff" />
            <Text style={styles.musicText} numberOfLines={1}>
              {item.music.title} • {item.music.artist}
            </Text>
          </TouchableOpacity>
        )}
      </View>

      {/* Right Action Rail (Instagram Reels style) */}
      <View style={styles.rightRail}>
        <TouchableOpacity onPress={handleFollow} style={styles.railAvatarWrap}>
          {avatarUri ? (
            <Image source={{ uri: avatarUri }} style={styles.railAvatar} />
          ) : (
            <View style={[styles.railAvatar, styles.avatarFallback]}>
              <Text style={{ color: "#fff", fontWeight: "800", fontSize: 16 }}>
                {(item.creator?.username?.[0] || "T").toUpperCase()}
              </Text>
            </View>
          )}
          {!isOwnReel && !following && (
            <View style={styles.railPlusBadge}>
              <TixoIcon name="plus" size={11} color="#000" strokeWidth={3} />
            </View>
          )}
        </TouchableOpacity>

        <TouchableOpacity onPress={handleLike} style={styles.actionBtn}>
          <TixoIcon name={liked ? "heart-filled" : "heart"} size={28} color={liked ? "#EF4444" : "#FFFFFF"} />
          <Text style={styles.count}>{likesCount}</Text>
        </TouchableOpacity>

        <TouchableOpacity onPress={openComments} style={styles.actionBtn}>
          <TixoIcon name="comment" size={26} color="#FFFFFF" />
          <Text style={styles.count}>{item.comments_count || 0}</Text>
        </TouchableOpacity>

        <TouchableOpacity onPress={handleRepost} style={styles.actionBtn}>
          <TixoIcon name="repost" size={26} color={reposted ? "#10B981" : "#FFFFFF"} />
          <Text style={styles.count}>{repostsCount}</Text>
        </TouchableOpacity>

        <TouchableOpacity onPress={() => setShareOpen(true)} style={styles.actionBtn}>
          <TixoIcon name="share" size={25} color="#FFFFFF" />
          <Text style={styles.count}>{sharesCount}</Text>
        </TouchableOpacity>

        <TouchableOpacity onPress={() => (isAuthed ? setGiftOpen(true) : openPhoneLogin())} style={styles.actionBtn}>
          <Text style={{ fontSize: 24 }}>🪙</Text>
          <Text style={styles.count}>Gift</Text>
        </TouchableOpacity>

        <TouchableOpacity onPress={() => setMoreOpen(true)} style={styles.actionBtn}>
          <TixoIcon name="more" size={24} color="#FFFFFF" />
        </TouchableOpacity>

        <TouchableOpacity onPress={handleUseAudio} activeOpacity={0.8} style={styles.musicDisc}>
          <TixoIcon name="music" size={16} color="#FFFFFF" />
        </TouchableOpacity>
      </View>

      {/* Share & Watermark Download Modal */}
      <Modal visible={shareOpen} transparent animationType="slide" onRequestClose={() => setShareOpen(false)}>
        <TouchableOpacity style={styles.modalBackdrop} activeOpacity={1} onPress={() => setShareOpen(false)}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Share & Download Reel</Text>
            <Text style={{ color: "#94A3B8", fontSize: 12, marginBottom: 14 }}>
              Video par Tixo logo aur @{item.creator?.username} watermark ke saath save ya share karein.
            </Text>
            <TouchableOpacity onPress={handleShareAnywhere} style={styles.moreRow}>
              <TixoIcon name="share" size={20} color="#EC4899" />
              <Text style={styles.moreText}>Share to WhatsApp, Instagram & Apps</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={handleDownloadWatermarked} style={styles.moreRow}>
              <TixoIcon name="download" size={20} color="#10B981" />
              <Text style={styles.moreText}>Download with Tixo @{item.creator?.username} Watermark</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={() => setShareOpen(false)} style={{ marginTop: 10, alignSelf: "center" }}>
              <Text style={{ color: "#94A3B8", fontWeight: "700" }}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </TouchableOpacity>
      </Modal>

      {/* More Options Modal */}
      <Modal visible={moreOpen} transparent animationType="fade">
        <TouchableOpacity style={styles.modalBackdrop} activeOpacity={1} onPress={() => setMoreOpen(false)}>
          <View style={styles.modalCard}>
            <TouchableOpacity onPress={handleSave} style={styles.moreRow}>
              <TixoIcon name={saved ? "bookmark-filled" : "bookmark"} size={20} color="#fff" />
              <Text style={styles.moreText}>{saved ? "Remove from Saved" : "Save Reel"}</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={handleDownloadWatermarked} style={styles.moreRow}>
              <TixoIcon name="download" size={20} color="#fff" />
              <Text style={styles.moreText}>Download (with Tixo Watermark)</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={handleReport} style={styles.moreRow}>
              <TixoIcon name="shield" size={20} color="#EF4444" />
              <Text style={[styles.moreText, { color: "#EF4444" }]}>Report Reel</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={() => setMoreOpen(false)} style={{ marginTop: 8, alignSelf: "center" }}>
              <Text style={{ color: "#94a3b8", fontWeight: "700" }}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </TouchableOpacity>
      </Modal>

      {/* Send Coin Gift Modal */}
      <Modal visible={giftOpen} transparent animationType="slide">
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Send 🪙 Coins to @{item.creator?.username}</Text>
            <Text style={styles.rateNote}>Rate: 1 Coin = ₹1.00 INR</Text>
            <TextInput
              keyboardType="numeric"
              value={giftCoins}
              onChangeText={setGiftCoins}
              style={styles.input}
              placeholder="Coins (e.g. 10, 50, 100)"
              placeholderTextColor="#94a3b8"
            />
            <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
              <TouchableOpacity onPress={() => setGiftOpen(false)} style={[styles.mBtn, { backgroundColor: "#475569" }]}>
                <Text style={styles.mBtnText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={handleGift} style={[styles.mBtn, { backgroundColor: "#EC4899" }]}>
                <Text style={styles.mBtnText}>Send ₹{giftCoins || 0}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Comments Modal */}
      <Modal visible={commentsOpen} transparent animationType="slide">
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { maxHeight: "70%" }]}>
            <Text style={styles.modalTitle}>Comments</Text>
            <ScrollView style={{ maxHeight: 280 }}>
              {comments.map((c) => (
                <View key={c.id} style={{ marginBottom: 10 }}>
                  <Text style={{ color: "#fff", fontWeight: "700" }}>@{c.user?.username}</Text>
                  <Text style={{ color: "#cbd5e1" }}>{c.text}</Text>
                </View>
              ))}
              {comments.length === 0 && <Text style={{ color: "#64748b", marginVertical: 12 }}>No comments yet.</Text>}
            </ScrollView>
            <View style={{ flexDirection: "row", marginTop: 10 }}>
              <TextInput
                value={newComment}
                onChangeText={setNewComment}
                placeholder={isAuthed ? "Write a comment..." : "Tap Post to login with phone..."}
                placeholderTextColor="#94a3b8"
                style={[styles.input, { flex: 1, marginBottom: 0, marginRight: 8 }]}
              />
              <TouchableOpacity onPress={postComment} style={[styles.mBtn, { backgroundColor: "#3B82F6" }]}>
                <Text style={styles.mBtnText}>Post</Text>
              </TouchableOpacity>
            </View>
            <TouchableOpacity onPress={() => setCommentsOpen(false)} style={{ marginTop: 10, alignSelf: "center" }}>
              <Text style={{ color: "#94a3b8" }}>Close</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { width, height: height - 64, backgroundColor: "#000" },
  video: { ...StyleSheet.absoluteFillObject },
  overlayBottom: { position: "absolute", bottom: 24, left: 14, right: 82 },
  creatorRow: { flexDirection: "row", alignItems: "center", marginBottom: 8 },
  avatarGradientRing: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 2,
    borderColor: "#EC4899",
    padding: 2,
    marginRight: 8,
  },
  smallAvatar: { width: "100%", height: "100%", borderRadius: 16 },
  avatarFallback: { backgroundColor: "#27272A", alignItems: "center", justifyContent: "center" },
  avatarInitial: { color: "#fff", fontWeight: "800", fontSize: 13 },
  username: { color: "#fff", fontSize: 15, fontWeight: "700", maxWidth: 135 },
  followBtn: {
    marginLeft: 10,
    borderWidth: 1.2,
    borderColor: "#fff",
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 8,
  },
  followingBtn: { backgroundColor: "rgba(255,255,255,0.18)", borderColor: "rgba(255,255,255,0.4)" },
  followText: { color: "#fff", fontWeight: "700", fontSize: 12 },
  caption: { color: "#f8fafc", fontSize: 13.5, marginBottom: 8, lineHeight: 19 },
  musicPill: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "rgba(0,0,0,0.48)",
    alignSelf: "flex-start",
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 14,
    gap: 6,
    maxWidth: width * 0.65,
  },
  musicText: { color: "#f1f5f9", fontSize: 12, fontWeight: "600" },
  rightRail: { position: "absolute", right: 10, bottom: 26, alignItems: "center" },
  railAvatarWrap: { marginBottom: 18, alignItems: "center" },
  railAvatar: { width: 42, height: 42, borderRadius: 21, borderWidth: 1.5, borderColor: "#fff" },
  railPlusBadge: {
    position: "absolute",
    bottom: -7,
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: "#FACC15",
    alignItems: "center",
    justifyContent: "center",
  },
  actionBtn: { alignItems: "center", marginBottom: 14 },
  count: { color: "#fff", fontSize: 11.5, fontWeight: "700", marginTop: 3 },
  musicDisc: {
    width: 34,
    height: 34,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: "#fff",
    backgroundColor: "#18181B",
    alignItems: "center",
    justifyContent: "center",
    marginTop: 4,
  },
  modalBackdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.72)", justifyContent: "flex-end" },
  modalCard: { backgroundColor: "#18181B", padding: 20, borderTopLeftRadius: 20, borderTopRightRadius: 20 },
  modalTitle: { color: "#fff", fontSize: 17, fontWeight: "700", marginBottom: 6 },
  rateNote: { color: "#F59E0B", fontSize: 13, marginBottom: 12, fontWeight: "600" },
  input: { backgroundColor: "#27272A", color: "#fff", padding: 12, borderRadius: 10, marginBottom: 12 },
  mBtn: { paddingVertical: 10, paddingHorizontal: 18, borderRadius: 10 },
  mBtnText: { color: "#fff", fontWeight: "700" },
  moreRow: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: "#27272A" },
  moreText: { color: "#fff", fontSize: 15, fontWeight: "600" },
});
