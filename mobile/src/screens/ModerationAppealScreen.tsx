import React, { useEffect, useState } from "react";
import { Alert, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";
import { useAppTheme } from "../../App";
import { api } from "../services/api";

export const ModerationAppealScreen: React.FC = () => {
  const { theme } = useAppTheme();
  const [items, setItems] = useState<any[]>([]);
  const [reason, setReason] = useState("");

  const load = async () => {
    try {
      const res = await api.getMyModeration();
      setItems(res.data.results || res.data || []);
    } catch {}
  };

  useEffect(() => {
    load();
  }, []);

  const appeal = async (videoId: string) => {
    if (!reason.trim()) return Alert.alert("Reason Required", "Explain why this video should be restored.");
    try {
      await api.submitAppeal(videoId, reason.trim());
      Alert.alert("Appeal Submitted", "A human moderator will review your video.");
      setReason("");
      load();
    } catch (e: any) {
      Alert.alert("Error", e.response?.data?.detail || "Could not submit appeal");
    }
  };

  return (
    <ScrollView style={[styles.container, { backgroundColor: theme.bg }]}>
      <Text style={[styles.header, { color: theme.text }]}>AI Moderation & Appeals</Text>
      <TextInput
        value={reason}
        onChangeText={setReason}
        placeholder="Appeal reason (if appealing a rejected video)..."
        placeholderTextColor={theme.subtext}
        style={[styles.input, { backgroundColor: theme.card, color: theme.text, borderColor: theme.border }]}
      />

      {items.map((m) => (
        <View key={m.id} style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}>
          <Text style={{ color: theme.text, fontWeight: "700" }}>{m.video_caption || "Untitled Video"}</Text>
          <Text style={{ color: theme.accent, marginVertical: 4 }}>
            Status: {m.moderation_status?.toUpperCase()} | Risk Score: {m.overall_risk_score}
          </Text>
          {m.moderation_status === "rejected" && (
            <TouchableOpacity onPress={() => appeal(m.video)} style={[styles.btn, { backgroundColor: theme.primary }]}>
              <Text style={{ color: "#fff", fontWeight: "700" }}>Submit Appeal</Text>
            </TouchableOpacity>
          )}
        </View>
      ))}
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, padding: 16 },
  header: { fontSize: 22, fontWeight: "800", marginBottom: 12 },
  input: { borderWidth: 1, borderRadius: 10, padding: 10, marginBottom: 12 },
  card: { borderWidth: 1, borderRadius: 12, padding: 14, marginBottom: 10 },
  btn: { padding: 10, borderRadius: 8, alignItems: "center", marginTop: 6 },
});
