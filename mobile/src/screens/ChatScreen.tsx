import { useFocusEffect, useIsFocused } from "@react-navigation/native";
import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Image,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { useAppTheme, useAuth } from "../../App";
import { TixoIcon } from "../components/TixoIcon";
import { api, API_BASE_URL } from "../services/api";

export const ChatScreen: React.FC = () => {
  const { theme } = useAppTheme();
  const { isAuthed, openPhoneLogin } = useAuth();
  const isFocused = useIsFocused();

  const [me, setMe] = useState<any>(null);
  const [rooms, setRooms] = useState<any[]>([]);
  const [suggestedUsers, setSuggestedUsers] = useState<any[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [activeRoom, setActiveRoom] = useState<any>(null);
  const [messages, setMessages] = useState<any[]>([]);
  const [text, setText] = useState("");
  const [loading, setLoading] = useState(false);

  const pollRef = useRef<any>(null);
  const hostBase = API_BASE_URL.replace("/api/v1", "");

  const resolveAvatar = (raw?: string) => {
    if (!raw) return "";
    return raw.startsWith("http") ? raw : `${hostBase}${raw}`;
  };

  const loadInbox = async (q = searchQuery) => {
    if (!isAuthed) return;
    setLoading(true);
    try {
      const [meRes, roomsRes, usersRes] = await Promise.all([
        api.getMe(),
        api.getChatRooms(),
        api.searchMessageUsers(q),
      ]);
      setMe(meRes.data);
      setRooms(roomsRes.data || []);
      setSuggestedUsers(usersRes.data || []);
    } catch {}
    setLoading(false);
  };

  useFocusEffect(
    useCallback(() => {
      if (isAuthed) {
        loadInbox(searchQuery);
      }
    }, [isAuthed])
  );

  const refreshMessages = async (roomId: string) => {
    try {
      const res = await api.getRoomMessages(roomId);
      setMessages(res.data || []);
    } catch {}
  };

  useEffect(() => {
    if (activeRoom?.id && isFocused) {
      pollRef.current = setInterval(() => {
        refreshMessages(activeRoom.id);
      }, 3500);
    }
    return () => {
      if (pollRef.current) clearInterval(pollRef.current);
    };
  }, [activeRoom?.id, isFocused]);

  const openRoom = async (room: any) => {
    setActiveRoom(room);
    await refreshMessages(room.id);
  };

  const startDMWithUser = async (userId: string) => {
    try {
      const res = await api.getOrCreateDM(userId);
      await openRoom(res.data);
      loadInbox("");
    } catch {}
  };

  const sendMsg = async () => {
    if (!text.trim() || !activeRoom) return;
    const msgText = text.trim();
    setText("");
    try {
      const res = await api.sendMessage(activeRoom.id, msgText);
      setMessages((prev) => [...prev, res.data]);
    } catch {}
  };

  const getOtherUser = (room: any) => {
    return (room.participants || []).find((p: any) => p.id !== me?.id) || room.participants?.[0] || null;
  };

  const getRoomDisplay = (room: any) => {
    if (room.name) return room.name;
    const other = getOtherUser(room);
    return other ? other.full_name || `@${other.username}` : "Direct Message";
  };

  if (!isAuthed) {
    return (
      <View style={[styles.center, { backgroundColor: theme.bg }]}>
        <TixoIcon name="message" size={44} color="#EC4899" />
        <Text style={{ color: theme.text, fontSize: 18, fontWeight: "800", marginTop: 12 }}>Tixo Messages</Text>
        <Text style={{ color: theme.subtext, marginTop: 6, marginBottom: 18 }}>Sign in to chat directly with creators</Text>
        <TouchableOpacity onPress={openPhoneLogin} style={styles.loginBtn}>
          <Text style={{ color: "#fff", fontWeight: "800" }}>Login with Phone</Text>
        </TouchableOpacity>
      </View>
    );
  }

  if (activeRoom) {
    const other = getOtherUser(activeRoom);
    const otherAvatar = resolveAvatar(other?.avatar || other?.avatar_url);

    return (
      <View style={[styles.container, { backgroundColor: theme.bg }]}>
        <View style={[styles.threadHeader, { borderBottomColor: theme.border }]}>
          <TouchableOpacity onPress={() => { setActiveRoom(null); loadInbox(""); }}>
            <TixoIcon name="back" size={24} color={theme.text} />
          </TouchableOpacity>
          {otherAvatar ? (
            <Image source={{ uri: otherAvatar }} style={styles.threadAvatarImg} />
          ) : (
            <View style={styles.threadAvatar}>
              <Text style={{ color: "#fff", fontWeight: "800" }}>
                {getRoomDisplay(activeRoom)[0]?.toUpperCase() || "T"}
              </Text>
            </View>
          )}
          <View style={{ flex: 1 }}>
            <Text style={[styles.threadTitle, { color: theme.text }]} numberOfLines={1}>
              {getRoomDisplay(activeRoom)}
            </Text>
            {other?.username ? (
              <Text style={{ color: theme.subtext, fontSize: 11 }}>@{other.username}</Text>
            ) : null}
          </View>
        </View>

        <FlatList
          data={messages}
          keyExtractor={(m) => m.id}
          contentContainerStyle={{ padding: 14, gap: 8 }}
          renderItem={({ item }) => {
            const isMine = item.sender?.id === me?.id;
            const senderAvatar = resolveAvatar(item.sender?.avatar || item.sender?.avatar_url);
            return (
              <View style={[styles.msgRow, isMine ? { justifyContent: "flex-end" } : { justifyContent: "flex-start" }]}>
                {!isMine && (
                  senderAvatar ? (
                    <Image source={{ uri: senderAvatar }} style={styles.msgAvatar} />
                  ) : (
                    <View style={[styles.msgAvatar, styles.msgAvatarFallback]}>
                      <Text style={{ color: "#fff", fontSize: 11, fontWeight: "800" }}>
                        {(item.sender?.username?.[0] || "T").toUpperCase()}
                      </Text>
                    </View>
                  )
                )}
                <View
                  style={[
                    styles.msgBubble,
                    isMine
                      ? { backgroundColor: "#EC4899" }
                      : { backgroundColor: theme.card, borderWidth: 1, borderColor: theme.border },
                  ]}
                >
                  {!isMine && (
                    <Text style={{ color: theme.primary, fontSize: 11, fontWeight: "700", marginBottom: 2 }}>
                      @{item.sender?.username}
                    </Text>
                  )}
                  <Text style={{ color: isMine ? "#fff" : theme.text, fontSize: 14 }}>{item.text}</Text>
                  {isMine && (
                    <View style={styles.tickRow}>
                      <Text style={{ color: item.is_read ? "#BAE6FD" : "rgba(255,255,255,0.65)", fontSize: 10, fontWeight: "700" }}>
                        {item.is_read ? "Seen" : "Sent"}
                      </Text>
                      <TixoIcon
                        name="check-double"
                        size={13}
                        color={item.is_read ? "#38BDF8" : "rgba(255,255,255,0.65)"}
                        strokeWidth={2.4}
                      />
                    </View>
                  )}
                </View>
              </View>
            );
          }}
        />

        <View style={[styles.inputBar, { borderTopColor: theme.border, backgroundColor: theme.card }]}>
          <TextInput
            value={text}
            onChangeText={setText}
            placeholder="Message..."
            placeholderTextColor={theme.subtext}
            style={[styles.msgInput, { color: theme.text, backgroundColor: theme.bg }]}
            onSubmitEditing={sendMsg}
            returnKeyType="send"
          />
          <TouchableOpacity onPress={sendMsg} style={styles.sendBtn}>
            <TixoIcon name="send" size={18} color="#fff" />
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: theme.bg }]}>
      <View style={styles.inboxHeader}>
        <Text style={[styles.inboxTitle, { color: theme.text }]}>Messages</Text>
      </View>

      <View style={[styles.searchBox, { backgroundColor: theme.card, borderColor: theme.border }]}>
        <TixoIcon name="search" size={17} color={theme.subtext} />
        <TextInput
          value={searchQuery}
          onChangeText={(v) => {
            setSearchQuery(v);
            loadInbox(v);
          }}
          placeholder="Search creators or chats..."
          placeholderTextColor={theme.subtext}
          style={{ flex: 1, color: theme.text, paddingVertical: 9 }}
        />
      </View>

      {suggestedUsers.length > 0 && (
        <View style={{ paddingLeft: 14, marginBottom: 10 }}>
          <Text style={{ color: theme.subtext, fontSize: 12, fontWeight: "700", marginBottom: 8 }}>CREATORS</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 14, paddingRight: 16 }}>
            {suggestedUsers.map((u) => {
              const av = resolveAvatar(u.avatar || u.avatar_url);
              return (
                <TouchableOpacity key={u.id} onPress={() => startDMWithUser(u.id)} style={{ alignItems: "center", width: 64 }}>
                  {av ? (
                    <Image source={{ uri: av }} style={styles.creatorRingImg} />
                  ) : (
                    <View style={styles.creatorRing}>
                      <Text style={{ color: "#fff", fontWeight: "800", fontSize: 16 }}>
                        {(u.username?.[0] || "T").toUpperCase()}
                      </Text>
                    </View>
                  )}
                  <Text style={{ color: theme.text, fontSize: 11, marginTop: 4 }} numberOfLines={1}>
                    @{u.username}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </View>
      )}

      {loading ? (
        <ActivityIndicator color="#EC4899" style={{ marginTop: 30 }} />
      ) : (
        <FlatList
          data={rooms}
          keyExtractor={(r) => r.id}
          renderItem={({ item }) => {
            const other = getOtherUser(item);
            const av = resolveAvatar(other?.avatar || other?.avatar_url);
            const lastByMe = item.last_message?.sender_id === me?.id;
            return (
              <TouchableOpacity onPress={() => openRoom(item)} style={[styles.roomRow, { borderBottomColor: theme.border }]}>
                {av ? (
                  <Image source={{ uri: av }} style={styles.roomAvatarImg} />
                ) : (
                  <View style={styles.roomAvatar}>
                    <Text style={{ color: "#fff", fontWeight: "800", fontSize: 16 }}>
                      {getRoomDisplay(item)[0]?.toUpperCase() || "T"}
                    </Text>
                  </View>
                )}
                <View style={{ flex: 1 }}>
                  <Text style={[styles.roomName, { color: theme.text }]} numberOfLines={1}>
                    {getRoomDisplay(item)}
                  </Text>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 4, marginTop: 2 }}>
                    {lastByMe && (
                      <TixoIcon
                        name="check-double"
                        size={13}
                        color={item.last_message?.is_read ? "#38BDF8" : theme.subtext}
                      />
                    )}
                    <Text style={{ color: theme.subtext, fontSize: 12, flex: 1 }} numberOfLines={1}>
                      {item.last_message?.text || "Tap to start chatting"}
                    </Text>
                  </View>
                </View>
                {item.unread_count > 0 && (
                  <View style={styles.unreadBadge}>
                    <Text style={{ color: "#fff", fontSize: 11, fontWeight: "800" }}>{item.unread_count}</Text>
                  </View>
                )}
              </TouchableOpacity>
            );
          }}
          ListEmptyComponent={
            <Text style={{ color: theme.subtext, textAlign: "center", marginTop: 40 }}>
              Tap any creator above to start a conversation.
            </Text>
          }
        />
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  center: { flex: 1, justifyContent: "center", alignItems: "center", padding: 24 },
  loginBtn: { backgroundColor: "#EC4899", paddingHorizontal: 22, paddingVertical: 12, borderRadius: 12 },
  inboxHeader: { paddingHorizontal: 16, paddingTop: 18, paddingBottom: 10 },
  inboxTitle: { fontSize: 22, fontWeight: "800" },
  searchBox: { flexDirection: "row", alignItems: "center", gap: 10, marginHorizontal: 14, marginBottom: 12, paddingHorizontal: 12, borderRadius: 12, borderWidth: 1 },
  creatorRing: { width: 52, height: 52, borderRadius: 26, backgroundColor: "#27272A", borderWidth: 2, borderColor: "#EC4899", alignItems: "center", justifyContent: "center" },
  creatorRingImg: { width: 52, height: 52, borderRadius: 26, borderWidth: 2, borderColor: "#EC4899" },
  roomRow: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingVertical: 13, borderBottomWidth: 1 },
  roomAvatar: { width: 46, height: 46, borderRadius: 23, backgroundColor: "#3B82F6", alignItems: "center", justifyContent: "center" },
  roomAvatarImg: { width: 46, height: 46, borderRadius: 23 },
  roomName: { fontSize: 15, fontWeight: "700" },
  unreadBadge: { backgroundColor: "#EC4899", minWidth: 22, height: 22, borderRadius: 11, alignItems: "center", justifyContent: "center", paddingHorizontal: 6 },
  threadHeader: { flexDirection: "row", alignItems: "center", gap: 12, padding: 14, borderBottomWidth: 1 },
  threadAvatar: { width: 36, height: 36, borderRadius: 18, backgroundColor: "#EC4899", alignItems: "center", justifyContent: "center" },
  threadAvatarImg: { width: 36, height: 36, borderRadius: 18 },
  threadTitle: { fontSize: 16, fontWeight: "800" },
  msgRow: { flexDirection: "row", alignItems: "flex-end", gap: 8 },
  msgAvatar: { width: 26, height: 26, borderRadius: 13 },
  msgAvatarFallback: { backgroundColor: "#334155", alignItems: "center", justifyContent: "center" },
  msgBubble: { maxWidth: "75%", paddingHorizontal: 13, paddingVertical: 9, borderRadius: 16 },
  tickRow: { flexDirection: "row", alignItems: "center", justifyContent: "flex-end", gap: 4, marginTop: 4 },
  inputBar: { flexDirection: "row", alignItems: "center", gap: 10, padding: 10, borderTopWidth: 1 },
  msgInput: { flex: 1, borderRadius: 20, paddingHorizontal: 16, paddingVertical: 10, fontSize: 14 },
  sendBtn: { width: 42, height: 42, borderRadius: 21, backgroundColor: "#EC4899", alignItems: "center", justifyContent: "center" },
});
