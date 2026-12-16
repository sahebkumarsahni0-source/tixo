import { useNavigation } from "@react-navigation/native";
import React, { useEffect, useState } from "react";
import { FlatList, Image, RefreshControl, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { useAppTheme } from "../../App";
import { BlueTickBadge } from "../components/BlueTickBadge";
import { TixoIcon } from "../components/TixoIcon";
import { api } from "../services/api";

const formatTime = (iso?: string) => {
  if (!iso) return "";
  try {
    const d = new Date(iso);
    const now = new Date();
    const sameDay = d.toDateString() === now.toDateString();
    if (sameDay) {
      return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    }
    return d.toLocaleDateString([], { day: "numeric", month: "short" });
  } catch {
    return "";
  }
};

const getActionBadge = (notifType = "") => {
  const t = notifType.toLowerCase();
  if (t.includes("like")) return { bg: "#EF4444", icon: "heart-filled" as const };
  if (t.includes("comment") || t.includes("reply")) return { bg: "#3B82F6", icon: "comment" as const };
  if (t.includes("share") || t.includes("repost")) return { bg: "#06B6D4", icon: "share" as const };
  if (t.includes("follow")) return { bg: "#EC4899", icon: "profile" as const };
  if (t.includes("gift") || t.includes("coin")) return { bg: "#F59E0B", icon: "award" as const };
  return { bg: "#8B5CF6", icon: "bell" as const };
};

export const NotificationsScreen: React.FC = () => {
  const { theme } = useAppTheme();
  const nav = useNavigation<any>();
  const [items, setItems] = useState<any[]>([]);
  const [refreshing, setRefreshing] = useState(false);

  const load = async () => {
    try {
      const res = await api.getNotifications();
      setItems(Array.isArray(res.data) ? res.data : res.data?.results || []);
      api.markNotificationsRead().catch(() => {});
    } catch {}
  };

  useEffect(() => {
    load();
  }, []);

  const onRefresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  return (
    <View style={[styles.container, { backgroundColor: theme.bg }]}>
      <View style={[styles.topBar, { borderBottomColor: theme.border }]}>
        <TouchableOpacity onPress={() => nav.goBack()} style={styles.backBtn}>
          <TixoIcon name="back" size={20} color={theme.text} />
        </TouchableOpacity>
        <Text style={[styles.header, { color: theme.text }]}>Notifications</Text>
        <View style={{ width: 32 }} />
      </View>

      <FlatList
        data={items}
        keyExtractor={(item) => String(item.id)}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={theme.primary} />}
        ListEmptyComponent={
          <View style={styles.emptyBox}>
            <TixoIcon name="bell" size={38} color={theme.subtext} />
            <Text style={{ color: theme.subtext, marginTop: 10, fontWeight: "600" }}>No notifications yet.</Text>
          </View>
        }
        renderItem={({ item }) => {
          const actor = item.actor;
          const badge = getActionBadge(item.notif_type || item.title);
          const avatarUri = actor?.avatar || actor?.avatar_url;
          const initials = (actor?.username || item.title || "T")[0].toUpperCase();

          return (
            <TouchableOpacity
              activeOpacity={0.8}
              onPress={() => {
                if (item.data?.room_id) nav.navigate("Messages");
              }}
              style={[
                styles.row,
                {
                  backgroundColor: item.is_read ? theme.bg : `${theme.primary}12`,
                  borderBottomColor: theme.border,
                },
              ]}
            >
              <View style={styles.avatarWrap}>
                {avatarUri ? (
                  <Image source={{ uri: avatarUri }} style={styles.avatar} />
                ) : (
                  <View style={[styles.avatar, { backgroundColor: theme.card, borderColor: theme.border, borderWidth: 1 }]}>
                    <Text style={{ color: theme.primary, fontWeight: "800", fontSize: 18 }}>{initials}</Text>
                  </View>
                )}
                <View style={[styles.actionBadge, { backgroundColor: badge.bg, borderColor: theme.bg }]}>
                  <TixoIcon name={badge.icon} size={10} color="#fff" />
                </View>
              </View>

              <View style={{ flex: 1 }}>
                <View style={{ flexDirection: "row", alignItems: "center", flexWrap: "wrap" }}>
                  {!!actor?.username && (
                    <View style={{ flexDirection: "row", alignItems: "center", marginRight: 5 }}>
                      <Text style={{ color: theme.text, fontWeight: "800", fontSize: 14 }}>@{actor.username}</Text>
                      <BlueTickBadge visible={actor.is_verified_blue_tick} tier={actor.verification_tier} size={13} />
                    </View>
                  )}
                  <Text style={{ color: theme.text, fontWeight: "600", fontSize: 13 }}>{item.title}</Text>
                </View>
                {!!item.body && (
                  <Text numberOfLines={2} style={{ color: theme.subtext, fontSize: 12.5, marginTop: 2 }}>
                    {item.body}
                  </Text>
                )}
                <Text style={{ color: theme.subtext, fontSize: 11, marginTop: 4 }}>{formatTime(item.created_at)}</Text>
              </View>

              {!item.is_read && <View style={[styles.unreadDot, { backgroundColor: theme.primary }]} />}
            </TouchableOpacity>
          );
        }}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  topBar: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 14, paddingTop: 14, paddingBottom: 12, borderBottomWidth: 1 },
  backBtn: { width: 32, height: 32, justifyContent: "center" },
  header: { fontSize: 19, fontWeight: "800" },
  emptyBox: { alignItems: "center", justifyContent: "center", paddingTop: 80 },
  row: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 14, paddingVertical: 12, borderBottomWidth: 0.5 },
  avatarWrap: { width: 50, height: 50, position: "relative" },
  avatar: { width: 48, height: 48, borderRadius: 24, alignItems: "center", justifyContent: "center" },
  actionBadge: { position: "absolute", bottom: 0, right: 0, width: 20, height: 20, borderRadius: 10, borderWidth: 2, alignItems: "center", justifyContent: "center" },
  unreadDot: { width: 8, height: 8, borderRadius: 4, marginLeft: 6 },
});
