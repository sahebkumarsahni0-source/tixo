import React, { useEffect, useState } from "react";
import { Alert, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";
import { useAppTheme } from "../../App";
import { BlueTickBadge } from "../components/BlueTickBadge";
import { api } from "../services/api";

export const LiveStreamScreen: React.FC = () => {
  const { theme } = useAppTheme();
  const [streams, setStreams] = useState<any[]>([]);
  const [title, setTitle] = useState("");
  const [myLive, setMyLive] = useState<any>(null);

  const load = async () => {
    try {
      const res = await api.getActiveLiveStreams();
      setStreams(res.data.results || res.data || []);
    } catch {}
  };

  useEffect(() => {
    load();
  }, []);

  const goLive = async () => {
    try {
      const res = await api.startLiveStream(title || "Live with fans!");
      setMyLive(res.data);
      load();
    } catch (e: any) {
      Alert.alert("Error", e.response?.data?.detail || "Cannot start live stream");
    }
  };

  const endLive = async () => {
    if (!myLive) return;
    await api.endLiveStream(myLive.id);
    setMyLive(null);
    load();
  };

  return (
    <ScrollView style={[styles.container, { backgroundColor: theme.bg }]}>
      <Text style={[styles.header, { color: theme.text }]}>Live Streams</Text>

      {!myLive ? (
        <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.primary }]}>
          <TextInput
            value={title}
            onChangeText={setTitle}
            placeholder="Live Stream Title..."
            placeholderTextColor={theme.subtext}
            style={[styles.input, { color: theme.text, borderColor: theme.border }]}
          />
          <TouchableOpacity onPress={goLive} style={[styles.btn, { backgroundColor: "#EF4444" }]}>
            <Text style={{ color: "#fff", fontWeight: "800" }}>🔴 Go Live Now</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <View style={[styles.card, { backgroundColor: theme.card, borderColor: "#EF4444" }]}>
          <Text style={{ color: "#EF4444", fontWeight: "800" }}>LIVE NOW: {myLive.title}</Text>
          <Text style={{ color: theme.subtext, marginVertical: 4 }}>Stream Key: {myLive.stream_key}</Text>
          <TouchableOpacity onPress={endLive} style={[styles.btn, { backgroundColor: "#475569", marginTop: 8 }]}>
            <Text style={{ color: "#fff", fontWeight: "700" }}>End Stream</Text>
          </TouchableOpacity>
        </View>
      )}

      {streams.map((s) => (
        <View key={s.id} style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}>
          <View style={{ flexDirection: "row", alignItems: "center" }}>
            <Text style={{ color: theme.text, fontWeight: "700" }}>@{s.host?.username}</Text>
            <BlueTickBadge visible={s.host?.is_verified_blue_tick} />
          </View>
          <Text style={{ color: theme.subtext, marginVertical: 4 }}>{s.title} • 👁️ {s.viewer_count}</Text>
          <TouchableOpacity
            onPress={() => api.giftCoins({ receiver_id: s.host.id, coins: 10, livestream_id: s.id }).then(() => Alert.alert("Sent!", "10 Coins (₹10) sent!"))}
            style={[styles.btn, { backgroundColor: theme.accent, marginTop: 6 }]}
          >
            <Text style={{ color: "#fff", fontWeight: "700" }}>🪙 Send 10 Coins (₹10)</Text>
          </TouchableOpacity>
        </View>
      ))}
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, padding: 16 },
  header: { fontSize: 22, fontWeight: "800", marginBottom: 12 },
  card: { borderWidth: 1, borderRadius: 12, padding: 14, marginBottom: 10 },
  input: { borderWidth: 1, borderRadius: 10, padding: 10, marginBottom: 10 },
  btn: { padding: 12, borderRadius: 10, alignItems: "center" },
});
