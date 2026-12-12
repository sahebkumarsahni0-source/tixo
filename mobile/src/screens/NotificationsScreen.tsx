import React, { useEffect, useState } from "react";
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { useAppTheme } from "../../App";
import { api } from "../services/api";

export const NotificationsScreen: React.FC = () => {
  const { theme } = useAppTheme();
  const [items, setItems] = useState<any[]>([]);

  const load = async () => {
    try {
      const res = await api.getNotifications();
      setItems(res.data.results || res.data || []);
    } catch {}
  };

  useEffect(() => {
    load();
  }, []);

  const markRead = async () => {
    await api.markNotificationsRead();
    load();
  };

  return (
    <ScrollView style={[styles.container, { backgroundColor: theme.bg }]}>
      <View style={styles.headerRow}>
        <Text style={[styles.header, { color: theme.text }]}>Notifications</Text>
        <TouchableOpacity onPress={markRead}>
          <Text style={{ color: theme.primary, fontWeight: "700" }}>Mark all read</Text>
        </TouchableOpacity>
      </View>

      {items.map((n) => (
        <View key={n.id} style={[styles.card, { backgroundColor: theme.card, borderColor: n.is_read ? theme.border : theme.primary }]}>
          <Text style={{ color: theme.text, fontWeight: "700" }}>{n.title}</Text>
          <Text style={{ color: theme.subtext, marginTop: 4 }}>{n.body}</Text>
        </View>
      ))}
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, padding: 16 },
  headerRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 14 },
  header: { fontSize: 22, fontWeight: "800" },
  card: { borderWidth: 1, borderRadius: 12, padding: 12, marginBottom: 10 },
});
