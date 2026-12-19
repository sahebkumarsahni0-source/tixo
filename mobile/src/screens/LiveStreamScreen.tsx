import React, { useEffect, useState } from "react";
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
import { Camera, useCameraDevice, useCameraPermission } from "react-native-vision-camera";
import { useAppTheme, useAuth } from "../../App";
import { BlueTickBadge } from "../components/BlueTickBadge";
import { TixoIcon } from "../components/TixoIcon";
import { api } from "../services/api";

const VIRTUAL_GIFTS = [
  { key: "rose", name: "Rose", coins: 1 },
  { key: "heart", name: "Heart", coins: 5 },
  { key: "fire", name: "Fire", coins: 10 },
  { key: "diamond", name: "Diamond", coins: 50 },
  { key: "crown", name: "Crown", coins: 100 },
  { key: "rocket", name: "Tixo Rocket", coins: 500 },
];

const BEAUTY_FILTERS = [
  { key: "natural", label: "Natural", tint: "transparent" },
  { key: "hd_glow", label: "HD Glow", tint: "rgba(255, 255, 255, 0.08)" },
  { key: "soft_skin", label: "Soft Skin", tint: "rgba(251, 207, 232, 0.12)" },
  { key: "vivid", label: "Vivid", tint: "rgba(236, 72, 153, 0.10)" },
  { key: "warm", label: "Warm", tint: "rgba(245, 158, 11, 0.12)" },
];

export const LiveStreamScreen: React.FC = () => {
  const { theme } = useAppTheme();
  const { isAuthed, openPhoneLogin } = useAuth();
  const [streams, setStreams] = useState<any[]>([]);
  const [ranking, setRanking] = useState<any[]>([]);
  const [rankingModal, setRankingModal] = useState(false);
  const [title, setTitle] = useState("");
  const [me, setMe] = useState<any>(null);
  const [activeRoom, setActiveRoom] = useState<any>(null);
  const [isHost, setIsHost] = useState(false);
  const [comments, setComments] = useState<any[]>([]);
  const [commentText, setCommentText] = useState("");
  const [giftModal, setGiftModal] = useState(false);
  const [giftSide, setGiftSide] = useState<"host" | "opponent">("host");
  const [pkModal, setPkModal] = useState(false);
  const [pkOpponentInput, setPkOpponentInput] = useState("");
  const [beautyModal, setBeautyModal] = useState(false);
  const [selectedBeauty, setSelectedBeauty] = useState("natural");
  const [selectedComment, setSelectedComment] = useState<any>(null);
  const [cameraPosition, setCameraPosition] = useState<"front" | "back">("front");
  const device = useCameraDevice(cameraPosition);
  const { hasPermission, requestPermission } = useCameraPermission();

  const load = async () => {
    try {
      const [streamsRes, meRes] = await Promise.all([
        api.getActiveLiveStreams(),
        isAuthed ? api.getMe().catch(() => ({ data: null })) : Promise.resolve({ data: null }),
      ]);
      setStreams(streamsRes.data.results || streamsRes.data || []);
      setMe(meRes.data);
    } catch {}
  };

  useEffect(() => {
    load();
  }, [isAuthed]);

  useEffect(() => {
    if (!activeRoom?.id) return;
    const fetchRoomState = async () => {
      try {
        const res = await api.getLiveComments(activeRoom.id);
        setComments(res.data || []);
      } catch {}
    };
    fetchRoomState();
    const timer = setInterval(fetchRoomState, 3000);
    return () => clearInterval(timer);
  }, [activeRoom?.id]);

  const goLive = async () => {
    if (!isAuthed) return openPhoneLogin();
    if (!hasPermission) await requestPermission();
    try {
      const res = await api.startLiveStream(title || "Tixo Live Stream!", selectedBeauty);
      setActiveRoom(res.data);
      setIsHost(true);
      setTitle("");
      load();
    } catch (e: any) {
      Alert.alert("Error", e.response?.data?.detail || "Could not start live stream");
    }
  };

  const joinRoom = async (item: any) => {
    try {
      const res = await api.joinLiveStream(item.id);
      setActiveRoom(res.data);
      setIsHost(me?.id && item.host?.id === me.id);
    } catch (e: any) {
      Alert.alert("Blocked", e?.response?.data?.detail || "Could not join this LIVE.");
    }
  };

  const endLive = async () => {
    if (!activeRoom) return;
    if (isHost) {
      try {
        await api.endLiveStream(activeRoom.id);
      } catch {}
    }
    setActiveRoom(null);
    setIsHost(false);
    setComments([]);
    load();
  };

  const openRanking = async () => {
    try {
      const res = await api.getLiveRanking();
      setRanking(res.data || []);
      setRankingModal(true);
    } catch {
      Alert.alert("Ranking", "Could not load LIVE ranking.");
    }
  };

  const sendComment = async () => {
    if (!isAuthed) return openPhoneLogin();
    if (!commentText.trim() || !activeRoom) return;
    try {
      const res = await api.addLiveComment(activeRoom.id, commentText.trim());
      setComments((prev) => [...prev, res.data]);
      setCommentText("");
    } catch (e: any) {
      Alert.alert("Chat Restricted", e?.response?.data?.detail || "Could not send comment.");
    }
  };

  const followUser = async (userId: string) => {
    if (!isAuthed) return openPhoneLogin();
    try {
      const res = await api.toggleFollow(userId);
      setComments((prev) => prev.map((c) => (c.user_id === userId ? { ...c, is_following: res.data.following } : c)));
      if (activeRoom?.host?.id === userId) {
        setActiveRoom((prev: any) => ({ ...prev, host: { ...prev.host, is_following: res.data.following } }));
      }
    } catch {}
  };

  const sendVirtualGift = async (giftKey: string) => {
    if (!isAuthed) return openPhoneLogin();
    if (!activeRoom?.id) return;
    try {
      const res = await api.sendLiveVirtualGift(activeRoom.id, giftKey, giftSide);
      setActiveRoom(res.data.stream);
      setGiftModal(false);
      Alert.alert("Gift Sent!", `Sent ${res.data.gift_name} (${res.data.coins} 🪙)!`);
    } catch (e: any) {
      Alert.alert("Gift Failed", e.response?.data?.detail || "Insufficient coins.");
    }
  };

  const handlePKAction = async (action: "start" | "end") => {
    if (!activeRoom?.id) return;
    try {
      const res = await api.toggleLivePK(activeRoom.id, action, pkOpponentInput.trim());
      setActiveRoom(res.data);
      setPkModal(false);
      setPkOpponentInput("");
    } catch (e: any) {
      Alert.alert("PK Battle", e?.response?.data?.detail || "Failed to update PK Battle.");
    }
  };

  const handleGuestAction = async (action: "join" | "leave" | "remove" | "toggle_mute", userId?: string) => {
    if (!isAuthed) return openPhoneLogin();
    if (!activeRoom?.id) return;
    try {
      const res = await api.manageLiveGuest(activeRoom.id, action, userId);
      setActiveRoom(res.data);
    } catch (e: any) {
      Alert.alert("Multi-Guest", e?.response?.data?.detail || "Could not update guest slot.");
    }
  };

  const handleModerate = async (action: string) => {
    if (!activeRoom?.id || !selectedComment) return;
    try {
      const res = await api.moderateLive(activeRoom.id, action, {
        comment_id: selectedComment.id,
        user_id: selectedComment.user_id,
      });
      if (action === "delete_comment") {
        setComments((prev) => prev.filter((c) => c.id !== selectedComment.id));
      }
      if (res.data?.moderators) {
        setActiveRoom((prev: any) => ({ ...prev, moderators: res.data.moderators }));
      }
      setSelectedComment(null);
      Alert.alert("Done", `Action applied: ${action.replace("_", " ")}`);
    } catch (e: any) {
      Alert.alert("Moderation", e?.response?.data?.detail || "Permission denied.");
    }
  };

  const applyBeautyFilter = async (fltKey: string) => {
    setSelectedBeauty(fltKey);
    setBeautyModal(false);
    if (activeRoom?.id && isHost) {
      api.setLiveBeautyFilter(activeRoom.id, fltKey).catch(() => {});
    }
  };

  const activeFilterObj = BEAUTY_FILTERS.find((f) => f.key === (activeRoom?.beauty_filter || selectedBeauty)) || BEAUTY_FILTERS[0];
  const canModerate = isHost || (me?.id && (activeRoom?.moderators || []).includes(me.id));
  const pkTotal = (activeRoom?.pk_host_score || 0) + (activeRoom?.pk_opponent_score || 0);
  const pkHostPct = pkTotal > 0 ? Math.round(((activeRoom?.pk_host_score || 0) / pkTotal) * 100) : 50;

  return (
    <View style={[styles.container, { backgroundColor: theme.bg }]}>
      <View style={styles.headerRow}>
        <Text style={[styles.header, { color: theme.text }]}>Live Streams</Text>
        <TouchableOpacity onPress={openRanking} style={[styles.rankBtn, { backgroundColor: theme.card, borderColor: theme.border }]}>
          <TixoIcon name="crown" size={16} color="#F59E0B" />
          <Text style={{ color: theme.text, fontWeight: "700", fontSize: 12 }}>LIVE Ranking</Text>
        </TouchableOpacity>
      </View>

      <View style={[styles.goLiveBox, { backgroundColor: theme.card, borderColor: theme.border }]}>
        <TextInput
          value={title}
          onChangeText={setTitle}
          placeholder="Stream title (e.g. Q&A + PK Battle)"
          placeholderTextColor={theme.subtext}
          style={[styles.input, { color: theme.text }]}
        />
        <TouchableOpacity onPress={goLive} style={[styles.liveBtn, { backgroundColor: theme.primary }]}>
          <Text style={{ color: "#fff", fontWeight: "700" }}>Go Live</Text>
        </TouchableOpacity>
      </View>

      <FlatList
        data={streams}
        keyExtractor={(item) => String(item.id)}
        ListEmptyComponent={<Text style={{ color: theme.subtext, marginTop: 20 }}>No live streams right now. Tap "Go Live" to start!</Text>}
        renderItem={({ item }) => (
          <TouchableOpacity onPress={() => joinRoom(item)} style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}>
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                <View style={styles.livePill}>
                  <Text style={{ color: "#fff", fontSize: 10, fontWeight: "800" }}>LIVE</Text>
                </View>
                {item.pk_active && (
                  <View style={[styles.livePill, { backgroundColor: "#7C3AED" }]}>
                    <Text style={{ color: "#fff", fontSize: 10, fontWeight: "800" }}>PK</Text>
                  </View>
                )}
                <Text style={{ color: theme.text, fontWeight: "700" }}>@{item.host?.username}</Text>
                <BlueTickBadge visible={item.host?.is_verified_blue_tick} tier={item.host?.verification_tier} />
              </View>
              <Text style={{ color: theme.subtext, fontSize: 12 }}>{item.viewer_count} watching</Text>
            </View>
            <Text style={{ color: theme.text, marginTop: 6, fontWeight: "600" }}>{item.title}</Text>
            <Text style={{ color: "#F59E0B", fontSize: 12, marginTop: 4, fontWeight: "700" }}>
              🪙 {item.total_coins_received} Coins earned
            </Text>
          </TouchableOpacity>
        )}
      />

      {/* Full-Screen Live Room Modal */}
      <Modal visible={!!activeRoom} animationType="slide" onRequestClose={endLive}>
        {activeRoom && (
          <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={styles.roomContainer}>
            {isHost && device && hasPermission ? (
              <Camera style={StyleSheet.absoluteFillObject} device={device} isActive={!!activeRoom} video audio={false} />
            ) : (
              <View style={styles.stageBackdrop}>
                <View style={styles.hostAvatarBig}>
                  {activeRoom.host?.avatar || activeRoom.host?.avatar_url ? (
                    <Image source={{ uri: activeRoom.host.avatar || activeRoom.host.avatar_url }} style={{ width: 92, height: 92, borderRadius: 46 }} />
                  ) : (
                    <Text style={{ color: "#fff", fontSize: 38, fontWeight: "800" }}>
                      {(activeRoom.host?.username || "T")[0].toUpperCase()}
                    </Text>
                  )}
                </View>
                <Text style={{ color: "#fff", fontSize: 20, fontWeight: "800", marginTop: 12 }}>
                  @{activeRoom.host?.username} is LIVE
                </Text>
                <Text style={{ color: "#E4E4E7", marginTop: 4 }}>{activeRoom.title}</Text>
              </View>
            )}
            {activeFilterObj.tint !== "transparent" && (
              <View pointerEvents="none" style={[StyleSheet.absoluteFillObject, { backgroundColor: activeFilterObj.tint }]} />
            )}

            {/* Top Bar */}
            <View style={styles.roomTop}>
              <View style={styles.hostBadge}>
                <View style={styles.liveDot} />
                <Text style={{ color: "#fff", fontWeight: "800" }}>@{activeRoom.host?.username}</Text>
                <BlueTickBadge visible={activeRoom.host?.is_verified_blue_tick} tier={activeRoom.host?.verification_tier} size={13} />
                {!isHost && activeRoom.host?.id !== me?.id && (
                  <TouchableOpacity
                    onPress={() => followUser(activeRoom.host.id)}
                    style={{ marginLeft: 8, backgroundColor: activeRoom.host?.is_following ? "#334155" : "#EC4899", paddingHorizontal: 9, paddingVertical: 3, borderRadius: 10 }}
                  >
                    <Text style={{ color: "#fff", fontSize: 11, fontWeight: "700" }}>
                      {activeRoom.host?.is_following ? "Following" : "+ Follow"}
                    </Text>
                  </TouchableOpacity>
                )}
              </View>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                <View style={styles.countChip}>
                  <Text style={{ color: "#F59E0B", fontWeight: "800", fontSize: 11 }}>🪙 {activeRoom.total_coins_received || 0}</Text>
                </View>
                <View style={styles.countChip}>
                  <Text style={{ color: "#fff", fontWeight: "700", fontSize: 11 }}>{activeRoom.viewer_count || 1}</Text>
                </View>
                {isHost && (
                  <TouchableOpacity onPress={() => setCameraPosition((p) => (p === "front" ? "back" : "front"))} style={styles.iconPillBtn}>
                    <TixoIcon name="flip" size={16} color="#fff" />
                  </TouchableOpacity>
                )}
                <TouchableOpacity onPress={endLive} style={[styles.closeRoomBtn, isHost && { backgroundColor: "#EF4444" }]}>
                  <Text style={{ color: "#fff", fontWeight: "800", fontSize: 11 }}>{isHost ? "End" : "X"}</Text>
                </TouchableOpacity>
              </View>
            </View>

            {/* PK Battle Split Bar */}
            {activeRoom.pk_active && (
              <View style={styles.pkBox}>
                <View style={styles.pkNamesRow}>
                  <Text style={{ color: "#F472B6", fontWeight: "800", fontSize: 12 }}>
                    @{activeRoom.host?.username}: {activeRoom.pk_host_score || 0} 🪙
                  </Text>
                  <Text style={{ color: "#fff", fontWeight: "900", fontSize: 12 }}>VS (PK)</Text>
                  <Text style={{ color: "#60A5FA", fontWeight: "800", fontSize: 12 }}>
                    @{activeRoom.pk_opponent_name || "Challenger"}: {activeRoom.pk_opponent_score || 0} 🪙
                  </Text>
                </View>
                <View style={styles.pkBarTrack}>
                  <View style={{ width: `${pkHostPct}%`, backgroundColor: "#EC4899", height: 8 }} />
                  <View style={{ flex: 1, backgroundColor: "#3B82F6", height: 8 }} />
                </View>
              </View>
            )}

            {/* Multi-Guest Slots (up to 5 guests + host = 6) */}
            {(activeRoom.guests || []).length > 0 && (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.guestRail} contentContainerStyle={{ gap: 8 }}>
                {(activeRoom.guests || []).map((g: any) => (
                  <TouchableOpacity
                    key={g.id}
                    onPress={() => isHost && handleGuestAction("toggle_mute", g.id)}
                    onLongPress={() => isHost && handleGuestAction("remove", g.id)}
                    style={styles.guestCard}
                  >
                    <Text style={{ color: "#fff", fontWeight: "800", fontSize: 11 }}>@{g.username}</Text>
                    <Text style={{ color: g.is_muted ? "#FCA5A5" : "#86EFAC", fontSize: 10 }}>
                      {g.is_muted ? "Muted" : "Live Mic"}
                    </Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
            )}

            {/* Host / Viewer Quick Action Tools */}
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.toolsStrip} contentContainerStyle={{ gap: 8 }}>
              {isHost && (
                <>
                  <TouchableOpacity onPress={() => (activeRoom.pk_active ? handlePKAction("end") : setPkModal(true))} style={styles.toolChip}>
                    <TixoIcon name="award" size={14} color="#FDE047" />
                    <Text style={styles.toolChipText}>{activeRoom.pk_active ? "End PK" : "PK Battle"}</Text>
                  </TouchableOpacity>
                  <TouchableOpacity onPress={() => setBeautyModal(true)} style={styles.toolChip}>
                    <TixoIcon name="sparkles" size={14} color="#F472B6" />
                    <Text style={styles.toolChipText}>Beauty ({activeFilterObj.label})</Text>
                  </TouchableOpacity>
                </>
              )}
              {!isHost && (
                <TouchableOpacity
                  onPress={() => {
                    const amGuest = (activeRoom.guests || []).some((g: any) => g.id === me?.id);
                    handleGuestAction(amGuest ? "leave" : "join");
                  }}
                  style={styles.toolChip}
                >
                  <TixoIcon name="users" size={14} color="#38BDF8" />
                  <Text style={styles.toolChipText}>
                    {(activeRoom.guests || []).some((g: any) => g.id === me?.id) ? "Leave Stage" : "Join Multi-Guest"}
                  </Text>
                </TouchableOpacity>
              )}
              <TouchableOpacity onPress={openRanking} style={styles.toolChip}>
                <TixoIcon name="crown" size={14} color="#F59E0B" />
                <Text style={styles.toolChipText}>Ranking</Text>
              </TouchableOpacity>
            </ScrollView>

            {/* Comments Feed (Tap comment for Host/Mod Chat Control) */}
            <View style={styles.commentsArea}>
              <FlatList
                data={comments}
                keyExtractor={(c) => String(c.id)}
                renderItem={({ item }) => (
                  <TouchableOpacity
                    activeOpacity={0.85}
                    onPress={() => canModerate && setSelectedComment(item)}
                    style={styles.commentRow}
                  >
                    {item.is_moderator && (
                      <View style={{ backgroundColor: "#2563EB", paddingHorizontal: 5, paddingVertical: 1, borderRadius: 6, marginRight: 5 }}>
                        <Text style={{ color: "#fff", fontSize: 9, fontWeight: "800" }}>MOD</Text>
                      </View>
                    )}
                    <Text style={{ color: "#F472B6", fontWeight: "800", fontSize: 12.5 }}>@{item.username}</Text>
                    <Text style={{ color: "#fff", fontSize: 12.5, flex: 1, marginLeft: 6 }}>{item.text}</Text>
                    {me?.id !== item.user_id && !item.is_following && (
                      <TouchableOpacity onPress={() => followUser(item.user_id)} style={styles.inlineFollow}>
                        <Text style={{ color: "#fff", fontSize: 10, fontWeight: "700" }}>Follow</Text>
                      </TouchableOpacity>
                    )}
                  </TouchableOpacity>
                )}
              />
            </View>

            {/* Bottom Input & Virtual Gift */}
            <View style={styles.roomBottom}>
              <TextInput
                value={commentText}
                onChangeText={setCommentText}
                placeholder="Say something nice..."
                placeholderTextColor="#94a3b8"
                style={styles.commentInput}
              />
              <TouchableOpacity onPress={sendComment} style={[styles.sendBtn, { backgroundColor: "#EC4899" }]}>
                <TixoIcon name="send" size={18} color="#fff" />
              </TouchableOpacity>
              {!isHost && (
                <TouchableOpacity onPress={() => setGiftModal(true)} style={styles.giftBtn}>
                  <Text style={{ fontSize: 18 }}>🪙</Text>
                </TouchableOpacity>
              )}
            </View>
          </KeyboardAvoidingView>
        )}
      </Modal>

      {/* Virtual Gifts Modal (Rose, Heart, Fire, Diamond, Crown, Rocket) */}
      <Modal visible={giftModal} transparent animationType="fade" onRequestClose={() => setGiftModal(false)}>
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { backgroundColor: theme.card }]}>
            <Text style={[styles.modalTitle, { color: theme.text }]}>Send Virtual Gift (🪙)</Text>
            {activeRoom?.pk_active && (
              <View style={{ flexDirection: "row", gap: 8, marginBottom: 12 }}>
                <TouchableOpacity
                  onPress={() => setGiftSide("host")}
                  style={[styles.sideBtn, { backgroundColor: giftSide === "host" ? "#EC4899" : theme.bg }]}
                >
                  <Text style={{ color: giftSide === "host" ? "#fff" : theme.text, fontWeight: "700", fontSize: 12 }}>
                    For @{activeRoom.host?.username}
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => setGiftSide("opponent")}
                  style={[styles.sideBtn, { backgroundColor: giftSide === "opponent" ? "#3B82F6" : theme.bg }]}
                >
                  <Text style={{ color: giftSide === "opponent" ? "#fff" : theme.text, fontWeight: "700", fontSize: 12 }}>
                    For @{activeRoom.pk_opponent_name || "Challenger"}
                  </Text>
                </TouchableOpacity>
              </View>
            )}
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
              {VIRTUAL_GIFTS.map((g) => (
                <TouchableOpacity
                  key={g.key}
                  onPress={() => sendVirtualGift(g.key)}
                  style={[styles.giftOption, { backgroundColor: theme.bg, borderColor: theme.border }]}
                >
                  <Text style={{ color: theme.text, fontWeight: "800", fontSize: 13 }}>{g.name}</Text>
                  <Text style={{ color: "#F59E0B", fontWeight: "800", fontSize: 12, marginTop: 2 }}>🪙 {g.coins}</Text>
                </TouchableOpacity>
              ))}
            </View>
            <TouchableOpacity onPress={() => setGiftModal(false)} style={{ marginTop: 14, alignItems: "center" }}>
              <Text style={{ color: theme.subtext, fontWeight: "700" }}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* PK Battle Modal */}
      <Modal visible={pkModal} transparent animationType="fade" onRequestClose={() => setPkModal(false)}>
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { backgroundColor: theme.card }]}>
            <Text style={[styles.modalTitle, { color: theme.text }]}>Start PK Battle</Text>
            <TextInput
              value={pkOpponentInput}
              onChangeText={setPkOpponentInput}
              placeholder="Opponent @username (optional)"
              placeholderTextColor={theme.subtext}
              style={[styles.pkInput, { color: theme.text, borderColor: theme.border, backgroundColor: theme.bg }]}
            />
            <View style={{ flexDirection: "row", gap: 10, marginTop: 12 }}>
              <TouchableOpacity onPress={() => setPkModal(false)} style={[styles.sideBtn, { backgroundColor: theme.bg }]}>
                <Text style={{ color: theme.text, fontWeight: "700" }}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={() => handlePKAction("start")} style={[styles.sideBtn, { backgroundColor: "#7C3AED" }]}>
                <Text style={{ color: "#fff", fontWeight: "800" }}>Start 3m PK</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Beauty Filters Modal */}
      <Modal visible={beautyModal} transparent animationType="fade" onRequestClose={() => setBeautyModal(false)}>
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { backgroundColor: theme.card }]}>
            <Text style={[styles.modalTitle, { color: theme.text }]}>LIVE Beauty Filters</Text>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
              {BEAUTY_FILTERS.map((f) => (
                <TouchableOpacity
                  key={f.key}
                  onPress={() => applyBeautyFilter(f.key)}
                  style={[styles.giftOption, { backgroundColor: selectedBeauty === f.key ? theme.primary : theme.bg, borderColor: theme.border }]}
                >
                  <Text style={{ color: selectedBeauty === f.key ? "#fff" : theme.text, fontWeight: "700" }}>{f.label}</Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>
        </View>
      </Modal>

      {/* Host / Moderator Chat Control Modal */}
      <Modal visible={!!selectedComment} transparent animationType="fade" onRequestClose={() => setSelectedComment(null)}>
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { backgroundColor: theme.card }]}>
            <Text style={[styles.modalTitle, { color: theme.text }]}>Moderate @{selectedComment?.username}</Text>
            <TouchableOpacity onPress={() => handleModerate("delete_comment")} style={styles.modActionBtn}>
              <Text style={{ color: "#EF4444", fontWeight: "700" }}>Delete Comment</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={() => handleModerate("mute")} style={styles.modActionBtn}>
              <Text style={{ color: "#F59E0B", fontWeight: "700" }}>Mute User in Chat</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={() => handleModerate("block")} style={styles.modActionBtn}>
              <Text style={{ color: "#EF4444", fontWeight: "700" }}>Block User from LIVE</Text>
            </TouchableOpacity>
            {isHost && (
              <TouchableOpacity
                onPress={() => handleModerate(selectedComment?.is_moderator ? "remove_mod" : "make_mod")}
                style={styles.modActionBtn}
              >
                <Text style={{ color: "#3B82F6", fontWeight: "700" }}>
                  {selectedComment?.is_moderator ? "Remove Moderator" : "Make LIVE Moderator"}
                </Text>
              </TouchableOpacity>
            )}
            <TouchableOpacity onPress={() => setSelectedComment(null)} style={{ marginTop: 10, alignItems: "center" }}>
              <Text style={{ color: theme.subtext, fontWeight: "700" }}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* LIVE Ranking Modal */}
      <Modal visible={rankingModal} transparent animationType="slide" onRequestClose={() => setRankingModal(false)}>
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { backgroundColor: theme.card, maxHeight: "75%" }]}>
            <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
              <Text style={[styles.modalTitle, { color: theme.text, marginBottom: 0 }]}>LIVE Creator Ranking</Text>
              <TouchableOpacity onPress={() => setRankingModal(false)}>
                <TixoIcon name="close" size={20} color={theme.text} />
              </TouchableOpacity>
            </View>
            <ScrollView>
              {ranking.length === 0 ? (
                <Text style={{ color: theme.subtext }}>No ranking data yet.</Text>
              ) : (
                ranking.map((r) => (
                  <View key={r.user_id} style={[styles.rankRow, { borderBottomColor: theme.border }]}>
                    <Text style={{ color: r.rank <= 3 ? "#F59E0B" : theme.subtext, fontWeight: "900", width: 28 }}>#{r.rank}</Text>
                    <View style={{ flex: 1, flexDirection: "row", alignItems: "center" }}>
                      <Text style={{ color: theme.text, fontWeight: "700" }}>@{r.username}</Text>
                      <BlueTickBadge tier={r.verification_tier} size={13} />
                    </View>
                    <Text style={{ color: "#F59E0B", fontWeight: "800" }}>🪙 {r.total_coins}</Text>
                  </View>
                ))
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, padding: 16 },
  headerRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 12 },
  header: { fontSize: 22, fontWeight: "800" },
  rankBtn: { flexDirection: "row", alignItems: "center", gap: 6, borderWidth: 1, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 10 },
  goLiveBox: { flexDirection: "row", borderWidth: 1, borderRadius: 12, padding: 6, marginBottom: 14, alignItems: "center" },
  input: { flex: 1, paddingHorizontal: 10 },
  liveBtn: { paddingHorizontal: 16, paddingVertical: 10, borderRadius: 10 },
  card: { borderWidth: 1, borderRadius: 14, padding: 14, marginBottom: 10 },
  livePill: { backgroundColor: "#EF4444", paddingHorizontal: 8, paddingVertical: 2, borderRadius: 6 },
  roomContainer: { flex: 1, backgroundColor: "#09090B" },
  stageBackdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: "#1E1B4B", alignItems: "center", justifyContent: "center", paddingBottom: 140 },
  hostAvatarBig: { width: 96, height: 96, borderRadius: 48, backgroundColor: "#EC4899", alignItems: "center", justifyContent: "center", borderWidth: 3, borderColor: "#fff" },
  roomTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingTop: 44, paddingHorizontal: 14 },
  hostBadge: { flexDirection: "row", alignItems: "center", backgroundColor: "rgba(0,0,0,0.55)", paddingHorizontal: 10, paddingVertical: 6, borderRadius: 20, maxWidth: "60%" },
  liveDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: "#EF4444", marginRight: 6 },
  countChip: { backgroundColor: "rgba(0,0,0,0.55)", paddingHorizontal: 9, paddingVertical: 6, borderRadius: 14 },
  iconPillBtn: { width: 30, height: 30, borderRadius: 15, backgroundColor: "rgba(0,0,0,0.55)", alignItems: "center", justifyContent: "center" },
  closeRoomBtn: { height: 30, paddingHorizontal: 10, borderRadius: 15, backgroundColor: "rgba(0,0,0,0.55)", alignItems: "center", justifyContent: "center" },
  pkBox: { marginHorizontal: 14, marginTop: 10, backgroundColor: "rgba(0,0,0,0.6)", padding: 10, borderRadius: 12 },
  pkNamesRow: { flexDirection: "row", justifyContent: "space-between", marginBottom: 6 },
  pkBarTrack: { flexDirection: "row", borderRadius: 6, overflow: "hidden" },
  guestRail: { position: "absolute", top: 150, left: 14, right: 14, maxHeight: 54 },
  guestCard: { backgroundColor: "rgba(0,0,0,0.65)", paddingHorizontal: 12, paddingVertical: 8, borderRadius: 12, borderWidth: 1, borderColor: "#38BDF8" },
  toolsStrip: { position: "absolute", bottom: 66, left: 12, right: 12, maxHeight: 40 },
  toolChip: { flexDirection: "row", alignItems: "center", gap: 5, backgroundColor: "rgba(0,0,0,0.6)", paddingHorizontal: 10, paddingVertical: 6, borderRadius: 14 },
  toolChipText: { color: "#fff", fontSize: 11, fontWeight: "700" },
  commentsArea: { position: "absolute", left: 12, right: 12, bottom: 112, height: 170 },
  commentRow: { flexDirection: "row", alignItems: "center", backgroundColor: "rgba(0,0,0,0.48)", paddingHorizontal: 10, paddingVertical: 6, borderRadius: 12, marginBottom: 6 },
  inlineFollow: { backgroundColor: "#EC4899", paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8, marginLeft: 6 },
  roomBottom: { position: "absolute", bottom: 14, left: 12, right: 12, flexDirection: "row", alignItems: "center", gap: 8 },
  commentInput: { flex: 1, backgroundColor: "rgba(0,0,0,0.65)", color: "#fff", borderRadius: 22, paddingHorizontal: 16, paddingVertical: 10, borderWidth: 1, borderColor: "rgba(255,255,255,0.2)" },
  sendBtn: { width: 42, height: 42, borderRadius: 21, alignItems: "center", justifyContent: "center" },
  giftBtn: { width: 42, height: 42, borderRadius: 21, backgroundColor: "rgba(245,158,11,0.3)", borderWidth: 1, borderColor: "#F59E0B", alignItems: "center", justifyContent: "center" },
  modalBackdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.7)", justifyContent: "center", padding: 20 },
  modalCard: { borderRadius: 18, padding: 18 },
  modalTitle: { fontSize: 17, fontWeight: "800", marginBottom: 12 },
  giftOption: { width: "30%", borderWidth: 1, borderRadius: 12, paddingVertical: 12, alignItems: "center" },
  sideBtn: { flex: 1, paddingVertical: 10, borderRadius: 10, alignItems: "center" },
  pkInput: { borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10 },
  modActionBtn: { paddingVertical: 11, borderBottomWidth: 0.5, borderBottomColor: "rgba(148,163,184,0.25)" },
  rankRow: { flexDirection: "row", alignItems: "center", paddingVertical: 10, borderBottomWidth: 0.5 },
});
