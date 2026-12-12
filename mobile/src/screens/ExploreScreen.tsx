import React, { useEffect, useState } from "react";
import { ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";
import { useAppTheme } from "../../App";
import { BlueTickBadge } from "../components/BlueTickBadge";
import { api } from "../services/api";

export const ExploreScreen: React.FC = () => {
  const { theme } = useAppTheme();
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

  return (
    <ScrollView style={[styles.container, { backgroundColor: theme.bg }]}>
      <Text style={[styles.header, { color: theme.text }]}>Explore & Trending</Text>
      <View style={{ flexDirection: "row", marginBottom: 16 }}>
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="Search creators, captions, #hashtags"
          placeholderTextColor={theme.subtext}
          style={[styles.input, { flex: 1, backgroundColor: theme.card, color: theme.text, borderColor: theme.border }]}
        />
        <TouchableOpacity onPress={() => search(query)} style={[styles.btn, { backgroundColor: theme.primary }]}>
          <Text style={{ color: "#fff", fontWeight: "700" }}>Go</Text>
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
        <View key={c.id} style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}>
          <View style={{ flexDirection: "row", alignItems: "center" }}>
            <Text style={{ color: theme.text, fontWeight: "700" }}>@{c.username}</Text>
            <BlueTickBadge visible={c.is_verified_blue_tick} />
          </View>
          <Text style={{ color: theme.subtext }}>{c.followers_count} followers</Text>
        </View>
      ))}

      <Text style={[styles.section, { color: theme.text }]}>Trending Videos ({data.videos.length})</Text>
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
  input: { borderWidth: 1, borderRadius: 10, padding: 10, marginRight: 8 },
  btn: { paddingHorizontal: 18, justifyContent: "center", borderRadius: 10 },
  section: { fontSize: 16, fontWeight: "700", marginVertical: 10 },
  tagWrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  tagChip: { borderWidth: 1, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 16 },
  card: { borderWidth: 1, borderRadius: 12, padding: 12, marginBottom: 8 },
});
