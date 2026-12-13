import { useNavigation } from "@react-navigation/native";
import React, { useEffect, useState } from "react";
import { ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";
import { useAppTheme, useAuth } from "../../App";
import { BlueTickBadge } from "../components/BlueTickBadge";
import { TixoIcon } from "../components/TixoIcon";
import { api } from "../services/api";

export const ExploreScreen: React.FC = () => {
  const { theme } = useAppTheme();
  const { isAuthed, openPhoneLogin } = useAuth();
  const nav = useNavigation<any>();
  const [query, setQuery] = useState("");
  const [data, setData] = useState<{ trending_hashtags: any[]; creators: any[]; videos: any[] }>({
    trending_hashtags: [],
    creators: [],
    videos: [],
  });

  const search = async (q = query, tag = "") => {
    try {
      const res = await api.explore(q, tag);
      setData(res.data);
    } catch {}
  };

  useEffect(() => {
    search("");
  }, []);

  const handleFollow = async (userId: string) => {
    if (!isAuthed) return openPhoneLogin();
    try {
      const res = await api.toggleFollow(userId);
      setData((prev) => ({
        ...prev,
        creators: prev.creators.map((c) => (c.id === userId ? { ...c, is_following: res.data.following } : c)),
      }));
    } catch {}
  };

  const handleMessage = async (userId: string) => {
    if (!isAuthed) return openPhoneLogin();
    try {
      await api.getOrCreateDM(userId);
      nav.navigate("Messages");
    } catch {}
  };

  return (
    <ScrollView style={[styles.container, { backgroundColor: theme.bg }]}>
      <Text style={[styles.header, { color: theme.text }]}>Explore & Search</Text>
      <View style={{ flexDirection: "row", marginBottom: 16 }}>
        <View style={[styles.searchWrap, { flex: 1, backgroundColor: theme.card, borderColor: theme.border }]}>
          <TixoIcon name="search" size={18} color={theme.subtext} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            onSubmitEditing={() => search(query)}
            returnKeyType="search"
            placeholder="Search creators, captions, #hashtags"
            placeholderTextColor={theme.subtext}
            style={[styles.input, { color: theme.text }]}
          />
        </View>
        <TouchableOpacity onPress={() => search(query)} style={[styles.btn, { backgroundColor: theme.primary }]}>
          <Text style={{ color: "#fff", fontWeight: "700" }}>Search</Text>
        </TouchableOpacity>
      </View>

      <Text style={[styles.section, { color: theme.text }]}>Trending Hashtags</Text>
      <View style={styles.tagWrap}>
        {data.trending_hashtags.map((t) => (
          <TouchableOpacity key={t.id} onPress={() => search("", t.name)} style={[styles.tagChip, { backgroundColor: theme.card, borderColor: theme.border }]}>
            <Text style={{ color: theme.primary, fontWeight: "700" }}>#{t.name}</Text>
          </TouchableOpacity>
        ))}
      </View>

      <Text style={[styles.section, { color: theme.text }]}>Creators</Text>
      {data.creators.map((c) => (
        <View key={c.id} style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border, flexDirection: "row", alignItems: "center" }]}>
          <View style={{ flex: 1 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
              <Text style={{ color: theme.text, fontWeight: "700" }}>@{c.username}</Text>
              <BlueTickBadge visible={c.is_verified_blue_tick} tier={c.verification_tier} />
            </View>
            <Text style={{ color: theme.subtext, fontSize: 12 }}>{c.followers_count} followers</Text>
          </View>
          <View style={{ flexDirection: "row", gap: 8 }}>
            <TouchableOpacity
              onPress={() => handleFollow(c.id)}
              style={[styles.smallBtn, { backgroundColor: c.is_following ? theme.bg : theme.primary, borderColor: theme.border }]}
            >
              <Text style={{ color: c.is_following ? theme.text : "#fff", fontWeight: "700", fontSize: 12 }}>
                {c.is_following ? "Following" : "Follow"}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={() => handleMessage(c.id)} style={[styles.smallBtn, { backgroundColor: theme.bg, borderColor: theme.border }]}>
              <TixoIcon name="message" size={14} color={theme.text} />
            </TouchableOpacity>
          </View>
        </View>
      ))}

      <Text style={[styles.section, { color: theme.text }]}>Trending Reels ({data.videos.length})</Text>
      {data.videos.map((v) => (
        <View key={v.id} style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}>
          <Text style={{ color: theme.text, fontWeight: "700" }}>@{v.creator?.username}</Text>
          <Text style={{ color: theme.subtext }}>{v.caption || "Short Video"} • {v.views_count} views • {v.likes_count} likes</Text>
        </View>
      ))}
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, padding: 16 },
  header: { fontSize: 22, fontWeight: "800", marginBottom: 12 },
  searchWrap: { flexDirection: "row", alignItems: "center", gap: 8, borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, marginRight: 8 },
  input: { flex: 1, paddingVertical: 10 },
  btn: { paddingHorizontal: 16, justifyContent: "center", borderRadius: 12 },
  section: { fontSize: 16, fontWeight: "700", marginVertical: 10 },
  tagWrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  tagChip: { borderWidth: 1, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 16 },
  card: { borderWidth: 1, borderRadius: 12, padding: 12, marginBottom: 8 },
  smallBtn: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 10, borderWidth: 1, justifyContent: "center", alignItems: "center" },
});
