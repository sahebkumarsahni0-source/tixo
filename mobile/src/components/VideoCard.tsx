import React, { useState } from "react";
import {
  Alert,
  Dimensions,
  Modal,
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

const { height, width } = Dimensions.get("window");

interface Props {
  item: any;
  isActive: boolean;
  onRefresh?: () => void;
}

export const VideoCard: React.FC<Props> = ({ item, isActive }) => {
  const { isAuthed, openPhoneLogin } = useAuth();
  const [liked, setLiked] = useState(item.is_liked);
  const [likesCount, setLikesCount] = useState(item.likes_count || 0);
  const [saved, setSaved] = useState(item.is_saved);
  const [following, setFollowing] = useState(item.creator?.is_following);
  const [giftOpen, setGiftOpen] = useState(false);
  const [giftCoins, setGiftCoins] = useState("10");
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [comments, setComments] = useState<any[]>([]);
  const [newComment, setNewComment] = useState("");

  const hostBase = API_BASE_URL.replace("/api/v1", "");
  const videoUri = item.playback_url?.startsWith("http")
    ? item.playback_url
    : `${hostBase}${item.playback_url}`;

  const handleLike = async () => {
    if (!isAuthed) return openPhoneLogin();
    const res = await api.toggleLike(item.id);
    setLiked(res.data.liked);
    setLikesCount((c: number) => (res.data.liked ? c + 1 : Math.max(0, c - 1)));
  };

  const handleSave = async () => {
    if (!isAuthed) return openPhoneLogin();
    const res = await api.toggleSave(item.id);
    setSaved(res.data.saved);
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
    const res = await api.getComments(item.id);
    setComments(res.data.results || res.data || []);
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

  return (
    <View style={styles.container}>
      <Video
        source={{ uri: videoUri }}
        style={styles.video}
        resizeMode="cover"
        repeat
        paused={!isActive}
      />

      <View style={styles.overlayBottom}>
        <View style={styles.creatorRow}>
          <Text style={styles.username}>@{item.creator?.username}</Text>
          <BlueTickBadge visible={item.creator?.is_verified_blue_tick} tier={item.creator?.verification_tier} />
          {!following && (
            <TouchableOpacity onPress={handleFollow} style={styles.followBtn}>
              <Text style={styles.followText}>Follow</Text>
            </TouchableOpacity>
          )}
        </View>
        <Text style={styles.caption}>{item.caption}</Text>
        {item.music && <Text style={styles.music}>♪ {item.music.title} - {item.music.artist}</Text>}
      </View>

      <View style={styles.rightRail}>
        <TouchableOpacity onPress={handleLike} style={styles.actionBtn}>
          <Text style={styles.icon}>{liked ? "❤️" : "🤍"}</Text>
          <Text style={styles.count}>{likesCount}</Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={openComments} style={styles.actionBtn}>
          <Text style={styles.icon}>💬</Text>
          <Text style={styles.count}>{item.comments_count}</Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={handleSave} style={styles.actionBtn}>
          <Text style={styles.icon}>{saved ? "🔖" : "📑"}</Text>
          <Text style={styles.count}>{saved ? "Saved" : "Save"}</Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={() => (isAuthed ? setGiftOpen(true) : openPhoneLogin())} style={styles.actionBtn}>
          <Text style={styles.icon}>🪙</Text>
          <Text style={styles.count}>Gift</Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={() => api.shareVideo(item.id)} style={styles.actionBtn}>
          <Text style={styles.icon}>↗️</Text>
          <Text style={styles.count}>{item.shares_count}</Text>
        </TouchableOpacity>
      </View>

      {/* Send Coin Gift Modal (1 Coin = ₹1.00) */}
      <Modal visible={giftOpen} transparent animationType="slide">
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Send Coins to @{item.creator?.username}</Text>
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
            {comments.map((c) => (
              <View key={c.id} style={{ marginBottom: 8 }}>
                <Text style={{ color: "#fff", fontWeight: "700" }}>@{c.user?.username}</Text>
                <Text style={{ color: "#cbd5e1" }}>{c.text}</Text>
              </View>
            ))}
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
  overlayBottom: { position: "absolute", bottom: 28, left: 16, right: 80 },
  creatorRow: { flexDirection: "row", alignItems: "center", marginBottom: 6 },
  username: { color: "#fff", fontSize: 16, fontWeight: "700" },
  followBtn: { marginLeft: 10, backgroundColor: "#EC4899", paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12 },
  followText: { color: "#fff", fontWeight: "700", fontSize: 12 },
  caption: { color: "#f8fafc", fontSize: 14, marginBottom: 4 },
  music: { color: "#e2e8f0", fontSize: 12 },
  rightRail: { position: "absolute", right: 12, bottom: 40, alignItems: "center" },
  actionBtn: { alignItems: "center", marginBottom: 18 },
  icon: { fontSize: 26 },
  count: { color: "#fff", fontSize: 12, fontWeight: "600", marginTop: 2 },
  modalBackdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.7)", justifyContent: "flex-end" },
  modalCard: { backgroundColor: "#18181B", padding: 20, borderTopLeftRadius: 20, borderTopRightRadius: 20 },
  modalTitle: { color: "#fff", fontSize: 17, fontWeight: "700", marginBottom: 6 },
  rateNote: { color: "#F59E0B", fontSize: 13, marginBottom: 12, fontWeight: "600" },
  input: { backgroundColor: "#27272A", color: "#fff", padding: 12, borderRadius: 10, marginBottom: 12 },
  mBtn: { paddingVertical: 10, paddingHorizontal: 18, borderRadius: 10 },
  mBtnText: { color: "#fff", fontWeight: "700" },
});
