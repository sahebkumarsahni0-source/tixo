import React, { useEffect, useState } from "react";
import { ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";
import { useAppTheme } from "../../App";
import { api } from "../services/api";

export const ChatScreen: React.FC = () => {
  const { theme } = useAppTheme();
  const [rooms, setRooms] = useState<any[]>([]);
  const [activeRoom, setActiveRoom] = useState<any>(null);
  const [messages, setMessages] = useState<any[]>([]);
  const [text, setText] = useState("");

  useEffect(() => {
    api.getChatRooms().then((r) => setRooms(r.data || [])).catch(() => {});
  }, []);

  const openRoom = async (room: any) => {
    setActiveRoom(room);
    const res = await api.getRoomMessages(room.id);
    setMessages(res.data || []);
  };

  const send = async () => {
    if (!activeRoom || !text.trim()) return;
    const res = await api.sendMessage(activeRoom.id, text.trim());
    setMessages([...messages, res.data]);
    setText("");
  };

  return (
    <View style={[styles.container, { backgroundColor: theme.bg }]}>
      <Text style={[styles.header, { color: theme.text }]}>
        {activeRoom ? activeRoom.name || "Direct Chat" : "Messages & Group Chats"}
      </Text>

      {!activeRoom ? (
        <ScrollView>
          {rooms.map((r) => (
            <TouchableOpacity key={r.id} onPress={() => openRoom(r)} style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}>
              <Text style={{ color: theme.text, fontWeight: "700" }}>
                {r.is_group ? `👥 ${r.name || "Group Chat"}` : "💬 Direct Message"}
              </Text>
              <Text style={{ color: theme.subtext }}>{r.participants?.length || 0} members</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      ) : (
        <View style={{ flex: 1 }}>
          <TouchableOpacity onPress={() => setActiveRoom(null)} style={{ marginBottom: 10 }}>
            <Text style={{ color: theme.primary }}>← Back to Chats</Text>
          </TouchableOpacity>
          <ScrollView style={{ flex: 1 }}>
            {messages.map((m) => (
              <View key={m.id} style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}>
                <Text style={{ color: theme.primary, fontWeight: "700" }}>@{m.sender?.username}</Text>
                <Text style={{ color: theme.text }}>{m.text}</Text>
              </View>
            ))}
          </ScrollView>
          <View style={{ flexDirection: "row", marginTop: 8 }}>
            <TextInput
              value={text}
              onChangeText={setText}
              placeholder="Type a message..."
              placeholderTextColor={theme.subtext}
              style={[styles.input, { flex: 1, backgroundColor: theme.card, color: theme.text, borderColor: theme.border }]}
            />
            <TouchableOpacity onPress={send} style={[styles.sendBtn, { backgroundColor: theme.primary }]}>
              <Text style={{ color: "#fff", fontWeight: "700" }}>Send</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, padding: 16 },
  header: { fontSize: 22, fontWeight: "800", marginBottom: 12 },
  card: { borderWidth: 1, borderRadius: 12, padding: 12, marginBottom: 8 },
  input: { borderWidth: 1, borderRadius: 10, padding: 10, marginRight: 8 },
  sendBtn: { justifyContent: "center", paddingHorizontal: 18, borderRadius: 10 },
});
