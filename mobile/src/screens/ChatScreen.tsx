import { useNavigation } from "@react-navigation/native";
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
import { useAppTheme, useAuth } from "../../App";
import { BlueTickBadge } from "../components/BlueTickBadge";
import { TixoIcon } from "../components/TixoIcon";
import { api } from "../services/api";

const WALLPAPERS: Record<string, string> = {
  default: "transparent",
  sunset: "rgba(249, 115, 22, 0.08)",
  ocean: "rgba(14, 165, 233, 0.09)",
  midnight: "rgba(15, 23, 42, 0.25)",
  rose: "rgba(236, 72, 153, 0.08)",
};

const REACTION_CHOICES = [
  { key: "heart", label: "Love" },
  { key: "like", label: "Like" },
  { key: "laugh", label: "Haha" },
  { key: "fire", label: "Fire" },
];

export const ChatScreen: React.FC = () => {
  const { theme } = useAppTheme();
  const { isAuthed, openPhoneLogin } = useAuth();
  const nav = useNavigation<any>();
  const [rooms, setRooms] = useState<any[]>([]);
  const [users, setUsers] = useState<any[]>([]);
  const [me, setMe] = useState<any>(null);
  const [searchQ, setSearchQ] = useState("");
  const [inboxTab, setInboxTab] = useState<"chats" | "requests">("chats");
  const [activeRoom, setActiveRoom] = useState<any>(null);
  const [messages, setMessages] = useState<any[]>([]);
  const [text, setText] = useState("");
  const [settingsModal, setSettingsModal] = useState(false);
  const [shareModal, setShareModal] = useState(false);
  const [groupModal, setGroupModal] = useState(false);
  const [groupName, setGroupName] = useState("");
  const [groupMemberIds, setGroupMemberIds] = useState<string[]>([]);
  const [reactMsg, setReactMsg] = useState<any>(null);
  const [shareReels, setShareReels] = useState<any[]>([]);
  const [shareLives, setShareLives] = useState<any[]>([]);
  const listRef = useRef<FlatList>(null);

  const loadInbox = async () => {
    if (!isAuthed) return;
    try {
      const [rRes, uRes, meRes] = await Promise.all([
        api.getChatRooms(),
        api.searchMessageUsers(searchQ),
        api.getMe().catch(() => ({ data: null })),
      ]);
      setRooms(rRes.data || []);
      setUsers(uRes.data || []);
      setMe(meRes.data);
    } catch {}
  };

  useEffect(() => {
    loadInbox();
  }, [isAuthed, searchQ]);

  const loadRoomMessages = async (roomId: string) => {
    try {
      const res = await api.getRoomMessages(roomId);
      if (Array.isArray(res.data)) {
        setMessages(res.data);
      } else {
        if (res.data?.room) setActiveRoom(res.data.room);
        setMessages(res.data?.messages || []);
      }
    } catch {}
  };

  const openRoom = async (room: any) => {
    setActiveRoom(room);
    await loadRoomMessages(room.id);
    setTimeout(() => listRef.current?.scrollToEnd({ animated: false }), 150);
  };

  useEffect(() => {
    if (!activeRoom?.id) return;
    const t = setInterval(() => {
      loadRoomMessages(activeRoom.id);
    }, 3000);
    return () => clearInterval(t);
  }, [activeRoom?.id]);

  const startDM = async (user: any) => {
    try {
      const res = await api.getOrCreateDM(user.id);
      await openRoom(res.data);
    } catch (e: any) {
      Alert.alert("Messaging", e?.response?.data?.detail || "Could not start chat");
    }
  };

  const handleTyping = (val: string) => {
    setText(val);
    if (activeRoom?.id) {
      api.setRoomTyping(activeRoom.id, val.trim().length > 0).catch(() => {});
    }
  };

  const sendMsg = async (msgType = "text", customText?: string, payload?: Record<string, any>) => {
    const finalText = (customText ?? text).trim();
    if ((!finalText && msgType === "text") || !activeRoom) return;
    try {
      const res = await api.sendMessage(activeRoom.id, finalText, msgType, payload);
      setMessages((prev) => [...prev, res.data]);
      if (msgType === "text") setText("");
      setShareModal(false);
      setTimeout(() => listRef.current?.scrollToEnd({ animated: true }), 100);
    } catch (e: any) {
      Alert.alert("Error", e?.response?.data?.detail || "Could not send message.");
    }
  };

  const sendChatGift = async (coins: number, giftName: string) => {
    if (!activeRoom?.id) return;
    try {
      const res = await api.sendChatGift(activeRoom.id, coins, giftName);
      setMessages((prev) => [...prev, res.data.message]);
      setShareModal(false);
    } catch (e: any) {
      Alert.alert("Gift Failed", e?.response?.data?.detail || "Insufficient coins.");
    }
  };

  const openSharePicker = async () => {
    setShareModal(true);
    try {
      const [feedRes, liveRes] = await Promise.all([
        api.getFeed(1).catch(() => ({ data: { results: [] } })),
        api.getActiveLiveStreams().catch(() => ({ data: [] })),
      ]);
      setShareReels((feedRes.data?.results || feedRes.data || []).slice(0, 5));
      setShareLives((liveRes.data?.results || liveRes.data || []).slice(0, 4));
    } catch {}
  };

  const handleReact = async (reaction: string) => {
    if (!reactMsg) return;
    try {
      const res = await api.reactToMessage(reactMsg.id, reaction);
      setMessages((prev) => prev.map((m) => (m.id === reactMsg.id ? { ...m, reactions: res.data.reactions } : m)));
      setReactMsg(null);
    } catch {}
  };

  const handleCreateGroup = async () => {
    if (groupMemberIds.length < 2) return Alert.alert("Group Chat", "Kam se kam 2 creators select karein.");
    try {
      const res = await api.createChatRoom(groupMemberIds, true, groupName.trim() || "Tixo Group");
      setGroupModal(false);
      setGroupName("");
      setGroupMemberIds([]);
      await loadInbox();
      openRoom(res.data);
    } catch {
      Alert.alert("Error", "Could not create group.");
    }
  };

  const renderAvatar = (userObj: any, size = 44) => {
    const uri = userObj?.avatar || userObj?.avatar_url;
    const initial = (userObj?.username || "T")[0].toUpperCase();
    return (
      <View style={{ width: size, height: size, position: "relative" }}>
        {uri ? (
          <Image source={{ uri }} style={{ width: size, height: size, borderRadius: size / 2 }} />
        ) : (
          <View style={[styles.avatarFallback, { width: size, height: size, borderRadius: size / 2, backgroundColor: theme.primary }]}>
            <Text style={{ color: "#fff", fontWeight: "800", fontSize: size * 0.42 }}>{initial}</Text>
          </View>
        )}
        {userObj?.is_online && <View style={[styles.onlineDot, { borderColor: theme.card }]} />}
      </View>
    );
  };

  if (!isAuthed) {
    return (
      <View style={[styles.center, { backgroundColor: theme.bg }]}>
        <Text style={{ color: theme.text, fontSize: 18, fontWeight: "700", marginBottom: 8 }}>Messages</Text>
        <Text style={{ color: theme.subtext, marginBottom: 16 }}>Login to message creators & join voice calls.</Text>
        <TouchableOpacity onPress={openPhoneLogin} style={[styles.btn, { backgroundColor: theme.primary }]}>
          <Text style={{ color: "#fff", fontWeight: "700" }}>Login with Mobile Number</Text>
        </TouchableOpacity>
      </View>
    );
  }

  if (activeRoom) {
    const other = (activeRoom.participants || []).find((p: any) => p.id !== me?.id) || activeRoom.participants?.[0];
    const title = activeRoom.is_group ? (activeRoom.name || "Group Chat") : `@${other?.username || "Chat"}`;
    const wallBg = WALLPAPERS[activeRoom.wallpaper || "default"] || "transparent";

    return (
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={[styles.container, { backgroundColor: theme.bg }]}>
        <View style={[styles.chatHeader, { backgroundColor: theme.card, borderBottomColor: theme.border }]}>
          <TouchableOpacity onPress={() => { setActiveRoom(null); loadInbox(); }} style={{ marginRight: 10 }}>
            <TixoIcon name="back" size={22} color={theme.text} />
          </TouchableOpacity>
          {other && renderAvatar(other, 38)}
          <View style={{ flex: 1, marginLeft: 10 }}>
            <View style={{ flexDirection: "row", alignItems: "center" }}>
              <Text style={{ color: theme.text, fontWeight: "800", fontSize: 15 }}>{title}</Text>
              {!activeRoom.is_group && <BlueTickBadge visible={other?.is_verified_blue_tick} tier={other?.verification_tier} size={13} />}
            </View>
            <Text style={{ color: activeRoom.typing_user ? theme.primary : theme.subtext, fontSize: 11 }}>
              {activeRoom.typing_user
                ? `@${activeRoom.typing_user} is typing...`
                : other?.is_online
                ? "Online • End-to-End Encrypted"
                : "Last seen recently • E2EE"}
            </Text>
          </View>
          <TouchableOpacity
            onPress={() => api.roomVoiceCall(activeRoom.id, "start").then((r) => setActiveRoom(r.data)).catch(() => {})}
            style={{ padding: 6 }}
          >
            <TixoIcon name="phone" size={19} color={theme.primary} />
          </TouchableOpacity>
          <TouchableOpacity onPress={() => setSettingsModal(true)} style={{ padding: 6 }}>
            <TixoIcon name="more" size={20} color={theme.text} />
          </TouchableOpacity>
        </View>

        {/* Message Request Banner */}
        {activeRoom.is_accepted === false && (
          <View style={[styles.reqBanner, { backgroundColor: theme.card, borderBottomColor: theme.border }]}>
            <Text style={{ color: theme.text, fontWeight: "700", fontSize: 12 }}>Message Request — Accept to chat?</Text>
            <View style={{ flexDirection: "row", gap: 8 }}>
              <TouchableOpacity
                onPress={() => api.handleRoomRequest(activeRoom.id, "accept").then(() => setActiveRoom({ ...activeRoom, is_accepted: true }))}
                style={[styles.miniPill, { backgroundColor: theme.primary }]}
              >
                <Text style={{ color: "#fff", fontWeight: "700", fontSize: 11 }}>Accept</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => api.handleRoomRequest(activeRoom.id, "decline").then(() => { setActiveRoom(null); loadInbox(); })}
                style={[styles.miniPill, { backgroundColor: "#EF4444" }]}
              >
                <Text style={{ color: "#fff", fontWeight: "700", fontSize: 11 }}>Decline</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}

        {/* Active Group/1:1 Voice Call Banner */}
        {!!activeRoom.active_call_by && (
          <View style={styles.callBanner}>
            <TixoIcon name="phone" size={15} color="#fff" />
            <Text style={{ color: "#fff", fontWeight: "700", fontSize: 12, flex: 1 }}>
              Voice Call active ({(activeRoom.active_call_participants || []).length} in call)
            </Text>
            <TouchableOpacity
              onPress={() => api.roomVoiceCall(activeRoom.id, "join").then((r) => setActiveRoom(r.data))}
              style={{ backgroundColor: "#16A34A", paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8 }}
            >
              <Text style={{ color: "#fff", fontWeight: "800", fontSize: 11 }}>Join</Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => api.roomVoiceCall(activeRoom.id, "end").then((r) => setActiveRoom(r.data))}
              style={{ backgroundColor: "#DC2626", paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8 }}
            >
              <Text style={{ color: "#fff", fontWeight: "800", fontSize: 11 }}>End</Text>
            </TouchableOpacity>
          </View>
        )}

        <View style={{ flex: 1, backgroundColor: wallBg }}>
          <FlatList
            ref={listRef}
            data={messages}
            keyExtractor={(m) => String(m.id)}
            contentContainerStyle={{ padding: 14 }}
            renderItem={({ item }) => {
              const mine = item.sender?.id === me?.id;
              const rxEntries = Object.entries(item.reactions || {});
              return (
                <TouchableOpacity
                  activeOpacity={0.85}
                  onLongPress={() => setReactMsg(item)}
                  style={[
                    styles.bubble,
                    mine ? { alignSelf: "flex-end", backgroundColor: theme.primary } : { alignSelf: "flex-start", backgroundColor: theme.card, borderWidth: 1, borderColor: theme.border },
                  ]}
                >
                  {activeRoom.is_group && !mine && (
                    <Text style={{ color: theme.primary, fontSize: 10.5, fontWeight: "800", marginBottom: 2 }}>@{item.sender?.username}</Text>
                  )}
                  {item.msg_type === "gift" && <Text style={{ fontSize: 16, marginBottom: 2 }}>🪙</Text>}
                  {item.msg_type === "reel" && (
                    <Text style={{ color: mine ? "#FDE047" : theme.primary, fontSize: 10.5, fontWeight: "800", marginBottom: 2 }}>REEL SHARED</Text>
                  )}
                  {item.msg_type === "live" && (
                    <Text style={{ color: "#EF4444", fontSize: 10.5, fontWeight: "800", marginBottom: 2 }}>LIVE STREAM</Text>
                  )}
                  <Text style={{ color: mine ? "#fff" : theme.text, fontSize: 14.5 }}>{item.text}</Text>
                  <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "flex-end", gap: 4, marginTop: 4 }}>
                    <Text style={{ color: mine ? "rgba(255,255,255,0.75)" : theme.subtext, fontSize: 10 }}>
                      {new Date(item.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                    </Text>
                    {mine && <TixoIcon name="check-double" size={14} color={item.is_read ? "#38BDF8" : "rgba(255,255,255,0.65)"} />}
                  </View>
                  {rxEntries.length > 0 && (
                    <View style={styles.rxPill}>
                      <Text style={{ fontSize: 10, color: theme.text, fontWeight: "700" }}>
                        {rxEntries.map(([u, r]) => `${r}`).slice(0, 3).join(" • ")} ({rxEntries.length})
                      </Text>
                    </View>
                  )}
                </TouchableOpacity>
              );
            }}
          />
        </View>

        <View style={[styles.inputRow, { backgroundColor: theme.card, borderTopColor: theme.border }]}>
          <TouchableOpacity onPress={openSharePicker} style={{ padding: 8 }}>
            <TixoIcon name="plus" size={22} color={theme.primary} />
          </TouchableOpacity>
          <TextInput
            value={text}
            onChangeText={handleTyping}
            placeholder="Message (E2EE Secured)..."
            placeholderTextColor={theme.subtext}
            style={[styles.input, { color: theme.text, backgroundColor: theme.bg }]}
          />
          <TouchableOpacity onPress={() => sendMsg("text")} style={[styles.sendBtn, { backgroundColor: theme.primary }]}>
            <TixoIcon name="send" size={18} color="#fff" />
          </TouchableOpacity>
        </View>

        {/* Message Reaction Modal */}
        <Modal visible={!!reactMsg} transparent animationType="fade" onRequestClose={() => setReactMsg(null)}>
          <TouchableOpacity activeOpacity={1} onPress={() => setReactMsg(null)} style={styles.modalBackdrop}>
            <View style={[styles.modalCard, { backgroundColor: theme.card, flexDirection: "row", justifyContent: "space-around" }]}>
              {REACTION_CHOICES.map((rc) => (
                <TouchableOpacity key={rc.key} onPress={() => handleReact(rc.key)} style={styles.rxChoiceBtn}>
                  <Text style={{ color: theme.text, fontWeight: "800" }}>{rc.label}</Text>
                </TouchableOpacity>
              ))}
            </View>
          </TouchableOpacity>
        </Modal>

        {/* Chat Room Settings Modal (Pin, Wallpaper, Disappearing, Block & Report) */}
        <Modal visible={settingsModal} transparent animationType="slide" onRequestClose={() => setSettingsModal(false)}>
          <View style={styles.modalBackdrop}>
            <View style={[styles.modalCard, { backgroundColor: theme.card }]}>
              <Text style={[styles.modalTitle, { color: theme.text }]}>Chat Privacy & Options</Text>

              <TouchableOpacity
                onPress={() => api.togglePinRoom(activeRoom.id).then((r) => { setActiveRoom({ ...activeRoom, is_pinned: r.data.is_pinned }); setSettingsModal(false); })}
                style={styles.optRow}
              >
                <TixoIcon name="pin" size={18} color={theme.primary} />
                <Text style={[styles.optText, { color: theme.text }]}>{activeRoom.is_pinned ? "Unpin Chat" : "Pin Conversation"}</Text>
              </TouchableOpacity>

              <Text style={{ color: theme.subtext, fontSize: 12, marginTop: 8, marginBottom: 6 }}>Chat Wallpaper</Text>
              <View style={{ flexDirection: "row", gap: 8, marginBottom: 10 }}>
                {Object.keys(WALLPAPERS).map((w) => (
                  <TouchableOpacity
                    key={w}
                    onPress={() => api.setRoomWallpaper(activeRoom.id, w).then((r) => setActiveRoom({ ...activeRoom, wallpaper: r.data.wallpaper }))}
                    style={[styles.miniPill, { backgroundColor: activeRoom.wallpaper === w ? theme.primary : theme.bg, borderWidth: 1, borderColor: theme.border }]}
                  >
                    <Text style={{ color: activeRoom.wallpaper === w ? "#fff" : theme.text, fontSize: 11, fontWeight: "700" }}>{w}</Text>
                  </TouchableOpacity>
                ))}
              </View>

              <Text style={{ color: theme.subtext, fontSize: 12, marginBottom: 6 }}>Disappearing Messages</Text>
              <View style={{ flexDirection: "row", gap: 8, marginBottom: 12 }}>
                {[{ l: "Off", s: 0 }, { l: "1h", s: 3600 }, { l: "24h", s: 86400 }, { l: "7d", s: 604800 }].map((d) => (
                  <TouchableOpacity
                    key={d.s}
                    onPress={() => api.setRoomDisappearing(activeRoom.id, d.s).then((r) => setActiveRoom({ ...activeRoom, disappear_seconds: r.data.disappear_seconds }))}
                    style={[styles.miniPill, { backgroundColor: activeRoom.disappear_seconds === d.s ? theme.primary : theme.bg, borderWidth: 1, borderColor: theme.border }]}
                  >
                    <Text style={{ color: activeRoom.disappear_seconds === d.s ? "#fff" : theme.text, fontSize: 11, fontWeight: "700" }}>{d.l}</Text>
                  </TouchableOpacity>
                ))}
              </View>

              <TouchableOpacity
                onPress={() => sendMsg("screenshot", "Screenshot protection alert: Screenshot detected in this chat.")}
                style={styles.optRow}
              >
                <TixoIcon name="shield" size={18} color="#3B82F6" />
                <Text style={[styles.optText, { color: theme.text }]}>Screenshot Notice (E2EE Active)</Text>
              </TouchableOpacity>

              {!activeRoom.is_group && other && (
                <TouchableOpacity
                  onPress={() => api.toggleBlockUser(other.id, "Blocked from chat").then(() => { setSettingsModal(false); setActiveRoom(null); loadInbox(); })}
                  style={styles.optRow}
                >
                  <TixoIcon name="slash" size={18} color="#EF4444" />
                  <Text style={[styles.optText, { color: "#EF4444" }]}>Block & Report @{other.username}</Text>
                </TouchableOpacity>
              )}

              <TouchableOpacity onPress={() => setSettingsModal(false)} style={{ marginTop: 12, alignItems: "center" }}>
                <Text style={{ color: theme.subtext, fontWeight: "700" }}>Close</Text>
              </TouchableOpacity>
            </View>
          </View>
        </Modal>

        {/* TIXO Special Chat Share Modal (Reels, LIVE, Profile, Gift) */}
        <Modal visible={shareModal} transparent animationType="slide" onRequestClose={() => setShareModal(false)}>
          <View style={styles.modalBackdrop}>
            <View style={[styles.modalCard, { backgroundColor: theme.card, maxHeight: "75%" }]}>
              <Text style={[styles.modalTitle, { color: theme.text }]}>Share in Chat</Text>
              <ScrollView>
                <Text style={{ color: theme.subtext, fontSize: 12, fontWeight: "700", marginBottom: 6 }}>Send 🪙 Gift in Chat</Text>
                <View style={{ flexDirection: "row", gap: 8, marginBottom: 14 }}>
                  {[1, 10, 50, 100].map((c) => (
                    <TouchableOpacity key={c} onPress={() => sendChatGift(c, `Chat Gift`)} style={[styles.miniPill, { backgroundColor: "#FEF3C7", borderWidth: 1, borderColor: "#F59E0B" }]}>
                      <Text style={{ color: "#92400E", fontWeight: "800" }}>🪙 {c}</Text>
                    </TouchableOpacity>
                  ))}
                </View>

                {me && (
                  <TouchableOpacity
                    onPress={() => sendMsg("profile", `Check out Creator Profile: @${me.username}`, { username: me.username })}
                    style={styles.optRow}
                  >
                    <TixoIcon name="profile" size={18} color={theme.primary} />
                    <Text style={[styles.optText, { color: theme.text }]}>Share My Creator Profile (@{me.username})</Text>
                  </TouchableOpacity>
                )}

                {shareLives.map((lv) => (
                  <TouchableOpacity
                    key={lv.id}
                    onPress={() => sendMsg("live", `Watch LIVE: @${lv.host?.username} - ${lv.title}`, { stream_id: lv.id })}
                    style={styles.optRow}
                  >
                    <TixoIcon name="live" size={18} color="#EF4444" />
                    <Text style={[styles.optText, { color: theme.text }]}>Share LIVE: @{lv.host?.username}</Text>
                  </TouchableOpacity>
                ))}

                {shareReels.map((r) => (
                  <TouchableOpacity
                    key={r.id}
                    onPress={() => sendMsg("reel", `Watch Reel by @${r.creator?.username}: ${r.caption || "Short Video"}`, { video_id: r.id })}
                    style={styles.optRow}
                  >
                    <TixoIcon name="reels" size={18} color={theme.primary} />
                    <Text numberOfLines={1} style={[styles.optText, { color: theme.text, flex: 1 }]}>
                      Reel: @{r.creator?.username} - {r.caption || "Reel"}
                    </Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
              <TouchableOpacity onPress={() => setShareModal(false)} style={{ marginTop: 10, alignItems: "center" }}>
                <Text style={{ color: theme.subtext, fontWeight: "700" }}>Cancel</Text>
              </TouchableOpacity>
            </View>
          </View>
        </Modal>
      </KeyboardAvoidingView>
    );
  }

  const displayedRooms = rooms.filter((r) => (inboxTab === "requests" ? r.is_accepted === false : r.is_accepted !== false));

  return (
    <View style={[styles.container, { backgroundColor: theme.bg, padding: 16 }]}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
        <Text style={[styles.header, { color: theme.text, marginBottom: 0 }]}>Messages</Text>
        <TouchableOpacity onPress={() => setGroupModal(true)} style={[styles.miniPill, { backgroundColor: theme.primary }]}>
          <Text style={{ color: "#fff", fontWeight: "700", fontSize: 12 }}>+ Group Call/Chat</Text>
        </TouchableOpacity>
      </View>

      <View style={[styles.searchWrap, { backgroundColor: theme.card, borderColor: theme.border }]}>
        <TixoIcon name="search" size={18} color={theme.subtext} />
        <TextInput
          value={searchQ}
          onChangeText={setSearchQ}
          placeholder="Search creators to message..."
          placeholderTextColor={theme.subtext}
          style={{ flex: 1, color: theme.text, paddingVertical: 10 }}
        />
      </View>

      <View style={{ flexDirection: "row", gap: 8, marginBottom: 12 }}>
        <TouchableOpacity onPress={() => setInboxTab("chats")} style={[styles.tabPill, { backgroundColor: inboxTab === "chats" ? theme.primary : theme.card }]}>
          <Text style={{ color: inboxTab === "chats" ? "#fff" : theme.text, fontWeight: "700", fontSize: 12 }}>Chats</Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={() => setInboxTab("requests")} style={[styles.tabPill, { backgroundColor: inboxTab === "requests" ? theme.primary : theme.card }]}>
          <Text style={{ color: inboxTab === "requests" ? "#fff" : theme.text, fontWeight: "700", fontSize: 12 }}>
            Message Requests ({rooms.filter((r) => r.is_accepted === false).length})
          </Text>
        </TouchableOpacity>
      </View>

      <ScrollView showsVerticalScrollIndicator={false}>
        <Text style={[styles.sectionTitle, { color: theme.subtext }]}>CREATORS</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 14 }}>
          {users.map((u) => (
            <TouchableOpacity key={u.id} onPress={() => startDM(u)} style={styles.creatorPill}>
              {renderAvatar(u, 52)}
              <Text numberOfLines={1} style={{ color: theme.text, fontSize: 11, fontWeight: "600", marginTop: 4 }}>@{u.username}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>

        <Text style={[styles.sectionTitle, { color: theme.subtext }]}>RECENT CHATS</Text>
        {displayedRooms.map((item) => {
          const other = (item.participants || []).find((p: any) => p.id !== me?.id) || item.participants?.[0];
          const label = item.is_group ? (item.name || "Group Chat") : `@${other?.username || "Creator"}`;
          const lastMsg = item.last_message;
          const lastMine = lastMsg?.sender_id === me?.id;
          return (
            <TouchableOpacity key={item.id} onPress={() => openRoom(item)} style={[styles.roomCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
              {renderAvatar(other, 46)}
              <View style={{ flex: 1, marginLeft: 12 }}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                  {item.is_pinned && <TixoIcon name="pin" size={12} color={theme.primary} />}
                  <Text style={{ color: theme.text, fontWeight: "700", fontSize: 15 }}>{label}</Text>
                  {!item.is_group && <BlueTickBadge visible={other?.is_verified_blue_tick} tier={other?.verification_tier} size={13} />}
                </View>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 4, marginTop: 2 }}>
                  {lastMine && <TixoIcon name="check-double" size={13} color={lastMsg?.is_read ? "#38BDF8" : theme.subtext} />}
                  <Text numberOfLines={1} style={{ color: theme.subtext, fontSize: 13, flex: 1 }}>
                    {lastMsg?.text || "Tap to start chatting"}
                  </Text>
                </View>
              </View>
              {item.unread_count > 0 && (
                <View style={[styles.unreadBadge, { backgroundColor: theme.primary }]}>
                  <Text style={{ color: "#fff", fontSize: 11, fontWeight: "800" }}>{item.unread_count}</Text>
                </View>
              )}
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      {/* Group Chat / Group Voice Call Modal */}
      <Modal visible={groupModal} transparent animationType="slide" onRequestClose={() => setGroupModal(false)}>
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { backgroundColor: theme.card, maxHeight: "75%" }]}>
            <Text style={[styles.modalTitle, { color: theme.text }]}>New Group Chat & Voice Call</Text>
            <TextInput
              value={groupName}
              onChangeText={setGroupName}
              placeholder="Group Name (e.g. Tixo Creators)"
              placeholderTextColor={theme.subtext}
              style={{ borderWidth: 1, borderColor: theme.border, borderRadius: 10, padding: 10, color: theme.text, marginBottom: 10 }}
            />
            <ScrollView style={{ maxHeight: 220 }}>
              {users.map((u) => {
                const picked = groupMemberIds.includes(u.id);
                return (
                  <TouchableOpacity
                    key={u.id}
                    onPress={() => setGroupMemberIds((prev) => (picked ? prev.filter((id) => id !== u.id) : [...prev, u.id]))}
                    style={[styles.optRow, { justifyContent: "space-between" }]}
                  >
                    <Text style={{ color: theme.text, fontWeight: "700" }}>@{u.username}</Text>
                    <TixoIcon name="check" size={18} color={picked ? theme.primary : theme.border} />
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
            <View style={{ flexDirection: "row", gap: 10, marginTop: 12 }}>
              <TouchableOpacity onPress={() => setGroupModal(false)} style={[styles.tabPill, { flex: 1, backgroundColor: theme.bg, alignItems: "center" }]}>
                <Text style={{ color: theme.text, fontWeight: "700" }}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={handleCreateGroup} style={[styles.tabPill, { flex: 1, backgroundColor: theme.primary, alignItems: "center" }]}>
                <Text style={{ color: "#fff", fontWeight: "800" }}>Create ({groupMemberIds.length})</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  center: { flex: 1, alignItems: "center", justifyContent: "center", padding: 20 },
  btn: { paddingHorizontal: 22, paddingVertical: 12, borderRadius: 12 },
  header: { fontSize: 22, fontWeight: "800", marginBottom: 12 },
  searchWrap: { flexDirection: "row", alignItems: "center", gap: 8, borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, marginBottom: 12 },
  sectionTitle: { fontSize: 11, fontWeight: "800", letterSpacing: 1, marginBottom: 8 },
  creatorPill: { alignItems: "center", width: 72, marginRight: 10 },
  avatarFallback: { alignItems: "center", justifyContent: "center" },
  onlineDot: { position: "absolute", bottom: 0, right: 0, width: 12, height: 12, borderRadius: 6, backgroundColor: "#22C55E", borderWidth: 2 },
  roomCard: { flexDirection: "row", alignItems: "center", borderWidth: 1, borderRadius: 14, padding: 12, marginBottom: 10 },
  unreadBadge: { minWidth: 22, height: 22, borderRadius: 11, alignItems: "center", justifyContent: "center", paddingHorizontal: 6 },
  chatHeader: { flexDirection: "row", alignItems: "center", paddingTop: 14, paddingBottom: 12, paddingHorizontal: 14, borderBottomWidth: 1 },
  reqBanner: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingHorizontal: 14, paddingVertical: 8, borderBottomWidth: 1 },
  callBanner: { flexDirection: "row", alignItems: "center", gap: 8, backgroundColor: "#15803D", paddingHorizontal: 14, paddingVertical: 8 },
  bubble: { maxWidth: "78%", paddingHorizontal: 14, paddingVertical: 10, borderRadius: 16, marginBottom: 10 },
  rxPill: { marginTop: 4, backgroundColor: "rgba(0,0,0,0.18)", paddingHorizontal: 7, paddingVertical: 2, borderRadius: 8, alignSelf: "flex-end" },
  inputRow: { flexDirection: "row", alignItems: "center", padding: 10, borderTopWidth: 1, gap: 6 },
  input: { flex: 1, borderRadius: 20, paddingHorizontal: 16, paddingVertical: 10 },
  sendBtn: { width: 42, height: 42, borderRadius: 21, alignItems: "center", justifyContent: "center" },
  tabPill: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 12 },
  miniPill: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 10 },
  modalBackdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.7)", justifyContent: "center", padding: 20 },
  modalCard: { borderRadius: 18, padding: 18 },
  modalTitle: { fontSize: 17, fontWeight: "800", marginBottom: 12 },
  optRow: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 11, borderBottomWidth: 0.5, borderBottomColor: "rgba(148,163,184,0.25)" },
  optText: { fontSize: 14, fontWeight: "600" },
  rxChoiceBtn: { paddingHorizontal: 14, paddingVertical: 10, borderRadius: 12 },
});
