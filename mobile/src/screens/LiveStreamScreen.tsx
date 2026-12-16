import { useIsFocused, useNavigation, useRoute } from "@react-navigation/native";
import React, { useEffect, useRef, useState } from "react";
import {
  Alert,
  FlatList,
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import {
  Camera,
  useCameraDevice,
  useCameraPermission,
  useMicrophonePermission,
} from "react-native-vision-camera";
import { useAppTheme, useAuth } from "../../App";
import { BlueTickBadge } from "../components/BlueTickBadge";
import { TixoIcon } from "../components/TixoIcon";
import { api } from "../services/api";

const GIFT_AMOUNTS = [10, 50, 100, 500];

export const LiveStreamScreen: React.FC = () => {
  const { theme } = useAppTheme();
  const { isAuthed, openPhoneLogin } = useAuth();
  const nav = useNavigation<any>();
  const route = useRoute<any>();
  const isFocused = useIsFocused();

  const [streams, setStreams] = useState<any[]>([]);
  const [title, setTitle] = useState("");
  const [activeStream, setActiveStream] = useState<any>(route.params?.stream || null);
  const [isHost, setIsHost] = useState(false);
  const [me, setMe] = useState<any>(null);

  const [cameraPos, setCameraPos] = useState<"front" | "back">("front");
  const device = useCameraDevice(cameraPos);
  const { hasPermission: hasCam, requestPermission: reqCam } = useCameraPermission();
  const { hasPermission: hasMic, requestPermission: reqMic } = useMicrophonePermission();

  const [comments, setComments] = useState<any[]>([]);
  const [commentText, setCommentText] = useState("");
  const [sendingComment, setSendingComment] = useState(false);

  const [giftOpen, setGiftOpen] = useState(false);
  const [sendingGift, setSendingGift] = useState(false);
  const [hostFollowing, setHostFollowing] = useState(false);

  const pollRef = useRef<any>(null);

  const loadStreams = async () => {
    try {
      const res = await api.getActiveLiveStreams();
      setStreams(res.data.results || res.data || []);
    } catch {}
  };

  const loadComments = async (streamId: string) => {
    try {
      const res = await api.getLiveComments(streamId);
      setComments(res.data || []);
    } catch {}
  };

  useEffect(() => {
    loadStreams();
    if (isAuthed) {
      api.getMe().then((r) => setMe(r.data)).catch(() => {});
    }
  }, [isAuthed]);

  useEffect(() => {
    if (route.params?.stream) {
      enterStream(route.params.stream, false);
    }
  }, [route.params?.stream?.id]);

  useEffect(() => {
    if (activeStream?.id && isFocused) {
      loadComments(activeStream.id);
      pollRef.current = setInterval(() => {
        loadComments(activeStream.id);
      }, 3000);
    }
    return () => {
      if (pollRef.current) clearInterval(pollRef.current);
    };
  }, [activeStream?.id, isFocused]);

  const ensurePermissions = async () => {
    const c = hasCam || (await reqCam());
    const m = hasMic || (await reqMic());
    return c && m;
  };

  const enterStream = async (stream: any, hostMode: boolean) => {
    setIsHost(hostMode);
    setActiveStream(stream);
    setHostFollowing(!!stream?.host?.is_following);
    if (!hostMode && stream?.id) {
      try {
        const res = await api.joinLiveStream(stream.id);
        setActiveStream(res.data);
      } catch {}
    }
  };

  const goLive = async () => {
    if (!isAuthed) {
      openPhoneLogin();
      return;
    }
    const granted = await ensurePermissions();
    if (!granted) {
      Alert.alert("Permission Needed", "Live jaane ke liye Camera aur Microphone permission allow karein.");
      return;
    }
    try {
      const res = await api.startLiveStream(title.trim() || "Live with fans!");
      await enterStream(res.data, true);
      loadStreams();
    } catch (e: any) {
      Alert.alert("Error", e.response?.data?.detail || "Cannot start live stream");
    }
  };

  const endLive = async () => {
    if (!activeStream) return;
    try {
      await api.endLiveStream(activeStream.id);
    } catch {}
    setActiveStream(null);
    setIsHost(false);
    setComments([]);
    loadStreams();
  };

  const leaveStream = () => {
    if (isHost) {
      Alert.alert("End Live?", "Kya aap apna live stream band karna chahte hain?", [
        { text: "Cancel", style: "cancel" },
        { text: "End Live", style: "destructive", onPress: endLive },
      ]);
      return;
    }
    setActiveStream(null);
    setComments([]);
    if (route.params?.stream) {
      nav.goBack();
    }
  };

  const handleFollowHost = async () => {
    if (!isAuthed) {
      openPhoneLogin();
      return;
    }
    if (!activeStream?.host?.id) return;
    try {
      const res = await api.toggleFollow(activeStream.host.id);
      setHostFollowing(!!res.data?.following);
    } catch {}
  };

  const handleFollowCommenter = async (userId: string) => {
    if (!isAuthed) {
      openPhoneLogin();
      return;
    }
    try {
      const res = await api.toggleFollow(userId);
      const following = !!res.data?.following;
      setComments((prev) =>
        prev.map((c) => (c.user_id === userId ? { ...c, is_following: following } : c))
      );
    } catch {}
  };

  const sendLiveComment = async () => {
    if (!isAuthed) {
      openPhoneLogin();
      return;
    }
    const text = commentText.trim();
    if (!text || !activeStream?.id || sendingComment) return;
    setSendingComment(true);
    try {
      const res = await api.addLiveComment(activeStream.id, text);
      setCommentText("");
      setComments((prev) => [...prev, res.data]);
    } catch (e: any) {
      Alert.alert("Error", e.response?.data?.detail || "Comment send nahi ho paya");
    } finally {
      setSendingComment(false);
    }
  };

  const sendGift = async (coins: number) => {
    if (!isAuthed) {
      setGiftOpen(false);
      openPhoneLogin();
      return;
    }
    if (!activeStream?.host?.id || sendingGift) return;
    setSendingGift(true);
    try {
      await api.giftCoins({
        receiver_id: activeStream.host.id,
        coins,
        livestream_id: activeStream.id,
        message: `Live gift ${coins} coins`,
      });
      setActiveStream((prev: any) =>
        prev ? { ...prev, total_coins_received: (prev.total_coins_received || 0) + coins } : prev
      );
      setGiftOpen(false);
      Alert.alert("Gift Sent!", `🪙 ${coins} Coins (₹${coins}) @${activeStream.host.username} ko bhej diye gaye!`);
    } catch (e: any) {
      Alert.alert("Insufficient Coins", e.response?.data?.detail || "Wallet me coins kam hain. Pehle coin buy karein.");
    } finally {
      setSendingGift(false);
    }
  };

  // ================= LIVE ROOM VIEW =================
  if (activeStream) {
    const host = activeStream.host || {};
    const isSelfHost = isHost || (me?.id && host?.id === me.id);

    return (
      <KeyboardAvoidingView
        style={styles.roomContainer}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        {/* Live Camera Feed when Host (shows creator face live!) or Blurred Host Backdrop for Viewers */}
        <View style={styles.stage}>
          {isSelfHost && device && hasCam ? (
            <Camera
              style={StyleSheet.absoluteFill}
              device={device}
              isActive={isFocused}
              video
              audio={hasMic}
            />
          ) : (
            <>
              {host.avatar_url ? (
                <Image source={{ uri: host.avatar_url }} style={styles.stageBgImage} blurRadius={16} />
              ) : null}
              <View style={styles.stageOverlay} />
              <View style={styles.centerHostPreview}>
                {host.avatar_url ? (
                  <Image source={{ uri: host.avatar_url }} style={styles.hostBigAvatar} />
                ) : (
                  <View style={[styles.hostBigAvatar, styles.hostAvatarFallback]}>
                    <TixoIcon name="live" size={38} color="#fff" />
                  </View>
                )}
                <Text style={styles.stageTitle}>{activeStream.title}</Text>
                <Text style={styles.stageSub}>@{host.username} is Live</Text>
              </View>
            </>
          )}
        </View>

        {/* Top Bar: Host Info + Follow + Live Count + Flip Camera + Close */}
        <View style={styles.roomTopBar}>
          <View style={styles.hostPill}>
            {host.avatar_url ? (
              <Image source={{ uri: host.avatar_url }} style={styles.hostSmallAvatar} />
            ) : (
              <View style={[styles.hostSmallAvatar, styles.hostAvatarFallback]}>
                <TixoIcon name="profile" size={16} color="#fff" />
              </View>
            )}
            <View style={{ maxWidth: 115 }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 3 }}>
                <Text style={styles.hostName} numberOfLines={1}>
                  @{host.username || "creator"}
                </Text>
                <BlueTickBadge visible={host.is_verified_blue_tick} tier={host.verification_tier} />
              </View>
              <Text style={styles.coinCountText}>🪙 {activeStream.total_coins_received || 0}</Text>
            </View>
            {!isSelfHost ? (
              <TouchableOpacity
                onPress={handleFollowHost}
                style={[styles.hostFollowBtn, hostFollowing && styles.followingBtn]}
              >
                <Text style={styles.hostFollowText}>{hostFollowing ? "Following" : "Follow"}</Text>
              </TouchableOpacity>
            ) : null}
          </View>

          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            {isSelfHost ? (
              <TouchableOpacity
                onPress={() => setCameraPos((p) => (p === "front" ? "back" : "front"))}
                style={styles.closeBtn}
              >
                <TixoIcon name="flip" size={17} color="#fff" />
              </TouchableOpacity>
            ) : null}
            <View style={styles.liveCountPill}>
              <View style={styles.redDot} />
              <Text style={styles.liveCountText}>LIVE • {activeStream.viewer_count || 1}</Text>
            </View>
            <TouchableOpacity onPress={leaveStream} style={styles.closeBtn}>
              <TixoIcon name="close" size={18} color="#fff" />
            </TouchableOpacity>
          </View>
        </View>

        {/* Live Comments Overlay (Each Commenter Has Follow Button) */}
        <View style={styles.commentsBox}>
          <FlatList
            data={comments}
            keyExtractor={(item) => item.id}
            showsVerticalScrollIndicator={false}
            renderItem={({ item }) => {
              const isMe = me?.id && item.user_id === me.id;
              return (
                <View style={styles.commentRow}>
                  <View style={{ flex: 1 }}>
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                      <Text style={styles.commentUser}>@{item.username}</Text>
                      <BlueTickBadge visible={!!item.verification_tier && item.verification_tier !== "none"} tier={item.verification_tier} />
                    </View>
                    <Text style={styles.commentText}>{item.text}</Text>
                  </View>
                  {!isMe ? (
                    <TouchableOpacity
                      onPress={() => handleFollowCommenter(item.user_id)}
                      style={[styles.commentFollowBtn, item.is_following && styles.followingBtn]}
                    >
                      <Text style={styles.commentFollowText}>
                        {item.is_following ? "Following" : "+ Follow"}
                      </Text>
                    </TouchableOpacity>
                  ) : null}
                </View>
              );
            }}
          />
        </View>

        {/* Bottom Bar: Comment Input + Send + Coin Gift / End */}
        <View style={styles.bottomBar}>
          <TextInput
            value={commentText}
            onChangeText={setCommentText}
            placeholder="Say something nice..."
            placeholderTextColor="#94A3B8"
            style={styles.commentInput}
            onSubmitEditing={sendLiveComment}
            returnKeyType="send"
          />
          <TouchableOpacity onPress={sendLiveComment} style={styles.sendBtn} disabled={sendingComment}>
            <TixoIcon name="send" size={18} color="#fff" />
          </TouchableOpacity>
          {!isSelfHost ? (
            <TouchableOpacity onPress={() => setGiftOpen(true)} style={styles.giftBtn}>
              <Text style={styles.giftBtnText}>🪙 Gift</Text>
            </TouchableOpacity>
          ) : (
            <TouchableOpacity onPress={leaveStream} style={[styles.giftBtn, { backgroundColor: "#EF4444" }]}>
              <Text style={styles.giftBtnText}>End</Text>
            </TouchableOpacity>
          )}
        </View>

        {/* Coin Gift Modal */}
        <Modal visible={giftOpen} transparent animationType="slide" onRequestClose={() => setGiftOpen(false)}>
          <View style={styles.modalBackdrop}>
            <View style={[styles.giftSheet, { backgroundColor: theme.card }]}>
              <View style={styles.giftHeader}>
                <Text style={[styles.giftTitle, { color: theme.text }]}>
                  🪙 Send Gift to @{host.username}
                </Text>
                <TouchableOpacity onPress={() => setGiftOpen(false)}>
                  <TixoIcon name="close" size={20} color={theme.subtext} />
                </TouchableOpacity>
              </View>
              <Text style={{ color: theme.subtext, fontSize: 12, marginBottom: 14 }}>
                1 Coin = ₹1 • Gifted coins creator ke withdrawable balance me add honge.
              </Text>
              <View style={styles.giftGrid}>
                {GIFT_AMOUNTS.map((amt) => (
                  <TouchableOpacity
                    key={amt}
                    disabled={sendingGift}
                    onPress={() => sendGift(amt)}
                    style={[styles.giftOption, { borderColor: theme.accent }]}
                  >
                    <Text style={{ fontSize: 22 }}>🪙</Text>
                    <Text style={[styles.giftAmt, { color: theme.text }]}>{amt} Coins</Text>
                    <Text style={{ color: theme.subtext, fontSize: 11 }}>₹{amt}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>
          </View>
        </Modal>
      </KeyboardAvoidingView>
    );
  }

  // ================= LIVE LOBBY VIEW =================
  return (
    <ScrollView style={[styles.container, { backgroundColor: theme.bg }]}>
      <View style={styles.lobbyHeader}>
        <TouchableOpacity onPress={() => nav.goBack()} style={styles.backIconBtn}>
          <TixoIcon name="back" size={22} color={theme.text} />
        </TouchableOpacity>
        <Text style={[styles.header, { color: theme.text }]}>Tixo Live</Text>
      </View>

      <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.primary }]}>
        <TextInput
          value={title}
          onChangeText={setTitle}
          placeholder="Live Stream Title..."
          placeholderTextColor={theme.subtext}
          style={[styles.input, { color: theme.text, borderColor: theme.border }]}
        />
        <TouchableOpacity
          onPress={goLive}
          style={[styles.btn, { backgroundColor: "#EF4444", flexDirection: "row", justifyContent: "center", gap: 8 }]}
        >
          <TixoIcon name="live" size={18} color="#fff" />
          <Text style={{ color: "#fff", fontWeight: "800" }}>Go Live Now</Text>
        </TouchableOpacity>
      </View>

      {streams.map((s) => (
        <TouchableOpacity
          key={s.id}
          onPress={() => enterStream(s, false)}
          style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}
        >
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
              <Text style={{ color: theme.text, fontWeight: "700" }}>@{s.host?.username}</Text>
              <BlueTickBadge visible={s.host?.is_verified_blue_tick} tier={s.host?.verification_tier} />
            </View>
            <View style={styles.liveCountPill}>
              <View style={styles.redDot} />
              <Text style={styles.liveCountText}>LIVE • {s.viewer_count || 1}</Text>
            </View>
          </View>
          <Text style={{ color: theme.subtext, marginVertical: 6 }}>{s.title}</Text>
          <View style={[styles.btn, { backgroundColor: theme.primary, marginTop: 4 }]}>
            <Text style={{ color: "#fff", fontWeight: "700" }}>Join Live Room</Text>
          </View>
        </TouchableOpacity>
      ))}
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, padding: 16 },
  lobbyHeader: { flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 14 },
  backIconBtn: { padding: 4 },
  header: { fontSize: 22, fontWeight: "800" },
  card: { borderWidth: 1, borderRadius: 14, padding: 14, marginBottom: 12 },
  input: { borderWidth: 1, borderRadius: 10, padding: 10, marginBottom: 10 },
  btn: { padding: 12, borderRadius: 10, alignItems: "center" },

  roomContainer: { flex: 1, backgroundColor: "#09090B" },
  stage: { ...StyleSheet.absoluteFillObject, justifyContent: "center", alignItems: "center" },
  stageBgImage: { ...StyleSheet.absoluteFillObject, opacity: 0.45 },
  stageOverlay: { ...StyleSheet.absoluteFillObject, backgroundColor: "rgba(9,9,11,0.55)" },
  centerHostPreview: { alignItems: "center", paddingHorizontal: 24, marginBottom: 90 },
  hostBigAvatar: { width: 96, height: 96, borderRadius: 48, borderWidth: 3, borderColor: "#EC4899" },
  hostAvatarFallback: { backgroundColor: "#27272A", alignItems: "center", justifyContent: "center" },
  stageTitle: { color: "#fff", fontSize: 18, fontWeight: "800", marginTop: 12, textAlign: "center" },
  stageSub: { color: "#CBD5E1", fontSize: 13, marginTop: 4 },

  roomTopBar: {
    position: "absolute",
    top: 16,
    left: 12,
    right: 12,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    zIndex: 10,
  },
  hostPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "rgba(0,0,0,0.55)",
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderRadius: 24,
  },
  hostSmallAvatar: { width: 32, height: 32, borderRadius: 16 },
  hostName: { color: "#fff", fontWeight: "700", fontSize: 12 },
  coinCountText: { color: "#FBBF24", fontSize: 11, fontWeight: "700" },
  hostFollowBtn: {
    backgroundColor: "#EC4899",
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 14,
  },
  followingBtn: { backgroundColor: "rgba(255,255,255,0.2)" },
  hostFollowText: { color: "#fff", fontSize: 11, fontWeight: "800" },

  liveCountPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: "rgba(239,68,68,0.9)",
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 14,
  },
  redDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: "#fff" },
  liveCountText: { color: "#fff", fontSize: 11, fontWeight: "800" },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: "rgba(0,0,0,0.55)",
    alignItems: "center",
    justifyContent: "center",
  },

  commentsBox: {
    position: "absolute",
    bottom: 72,
    left: 12,
    right: 12,
    maxHeight: 240,
  },
  commentRow: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "rgba(0,0,0,0.52)",
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 12,
    marginBottom: 6,
    gap: 8,
  },
  commentUser: { color: "#F472B6", fontWeight: "700", fontSize: 12 },
  commentText: { color: "#fff", fontSize: 13, marginTop: 1 },
  commentFollowBtn: {
    backgroundColor: "#EC4899",
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 10,
  },
  commentFollowText: { color: "#fff", fontSize: 11, fontWeight: "800" },

  bottomBar: {
    position: "absolute",
    bottom: 14,
    left: 12,
    right: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  commentInput: {
    flex: 1,
    backgroundColor: "rgba(24,24,27,0.88)",
    color: "#fff",
    borderRadius: 22,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.18)",
  },
  sendBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: "#EC4899",
    alignItems: "center",
    justifyContent: "center",
  },
  giftBtn: {
    backgroundColor: "#F59E0B",
    paddingHorizontal: 14,
    height: 42,
    borderRadius: 21,
    alignItems: "center",
    justifyContent: "center",
  },
  giftBtnText: { color: "#fff", fontWeight: "800", fontSize: 13 },

  modalBackdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.65)", justifyContent: "flex-end" },
  giftSheet: { borderTopLeftRadius: 22, borderTopRightRadius: 22, padding: 18 },
  giftHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 6 },
  giftTitle: { fontSize: 17, fontWeight: "800" },
  giftGrid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  giftOption: {
    width: "48%",
    borderWidth: 1.5,
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: "center",
    gap: 4,
  },
  giftAmt: { fontSize: 15, fontWeight: "800" },
});
