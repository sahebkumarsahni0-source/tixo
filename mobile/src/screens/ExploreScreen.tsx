import { useNavigation } from "@react-navigation/native";
import React, { useEffect, useState } from "react";
import { Dimensions, Image, Modal, RefreshControl, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";
import Video from "react-native-video";
import { useAppTheme, useAuth } from "../../App";
import { BlueTickBadge } from "../components/BlueTickBadge";
import { TixoIcon } from "../components/TixoIcon";
import { api } from "../services/api";

const { width } = Dimensions.get("window");
const GRID_CARD_W = (width - 44) / 3;

const getThumb = (v: any): string => {
  if (v?.thumbnail) return v.thumbnail;
  if (v?.thumbnail_url) return v.thumbnail_url;
  const u = v?.playback_url || v?.video_url || "";
  if (u.includes("res.cloudinary.com") && u.includes("/video/upload/")) {
    return u.replace("/video/upload/", "/video/upload/so_0,w_420,h_720,c_fill/").replace(/\.(mp4|mov|webm|mkv)$/i, ".jpg");
  }
  return "";
};

export const ExploreScreen: React.FC = () => {
  const { theme } = useAppTheme();
  const { isAuthed, openPhoneLogin } = useAuth();
  const nav = useNavigation<any>();
  const [query, setQuery] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const [activeReel, setActiveReel] = useState<any | null>(null);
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

  const onRefresh = async () => {
    setRefreshing(true);
    await search(query);
    setRefreshing(false);
  };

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
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <ScrollView
        style={[styles.container, { backgroundColor: theme.bg }]}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={theme.primary} />}
      >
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
        <View style={styles.reelGrid}>
          {data.videos.map((v) => {
            const thumb = getThumb(v);
            return (
              <TouchableOpacity
                key={v.id}
                onPress={() => setActiveReel(v)}
                activeOpacity={0.85}
                style={[styles.reelThumbCard, { backgroundColor: "#18181B", borderColor: theme.border }]}
              >
                {thumb ? (
                  <Image source={{ uri: thumb }} style={StyleSheet.absoluteFillObject} resizeMode="cover" />
                ) : (
                  <View style={[StyleSheet.absoluteFillObject, { justifyContent: "center", alignItems: "center", backgroundColor: "#1E1B4B" }]}>
                    <TixoIcon name="reels" size={28} color="#fff" />
                  </View>
                )}
                <View style={styles.reelTopBadge}>
                  <TixoIcon name="play" size={11} color="#fff" />
                  <Text style={styles.reelBadgeText}>{v.views_count || 0}</Text>
                </View>
                <View style={styles.reelBottomOverlay}>
                  <View style={{ flexDirection: "row", alignItems: "center" }}>
                    <Text numberOfLines={1} style={styles.reelCreatorText}>@{v.creator?.username}</Text>
                    <BlueTickBadge visible={v.creator?.is_verified_blue_tick} tier={v.creator?.verification_tier} size={11} />
                  </View>
                  {!!v.caption && (
                    <Text numberOfLines={1} style={{ color: "#E4E4E7", fontSize: 10 }}>{v.caption}</Text>
                  )}
                </View>
              </TouchableOpacity>
            );
          })}
        </View>
        <View style={{ height: 30 }} />
      </ScrollView>

      <Modal visible={!!activeReel} animationType="slide" onRequestClose={() => setActiveReel(null)}>
        {activeReel && (
          <View style={{ flex: 1, backgroundColor: "#000" }}>
            <Video
              source={{ uri: activeReel.playback_url || activeReel.video_url }}
              style={StyleSheet.absoluteFillObject}
              resizeMode="cover"
              repeat
            />
            <TouchableOpacity onPress={() => setActiveReel(null)} style={styles.closeModalBtn}>
              <TixoIcon name="close" size={22} color="#fff" />
            </TouchableOpacity>
            <View style={styles.modalFooter}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                <Text style={{ color: "#fff", fontWeight: "800", fontSize: 16 }}>@{activeReel.creator?.username}</Text>
                <BlueTickBadge visible={activeReel.creator?.is_verified_blue_tick} tier={activeReel.creator?.verification_tier} />
              </View>
              {!!activeReel.caption && <Text style={{ color: "#E4E4E7", marginTop: 4 }}>{activeReel.caption}</Text>}
              {!!activeReel.music && (
                <TouchableOpacity
                  onPress={() => {
                    const m = activeReel.music;
                    setActiveReel(null);
                    nav.navigate("Upload", { preselectedMusic: m });
                  }}
                  style={styles.useAudioBtn}
                >
                  <TixoIcon name="music" size={14} color="#fff" />
                  <Text style={{ color: "#fff", fontWeight: "700", fontSize: 12 }}>Use Audio: {activeReel.music.title}</Text>
                </TouchableOpacity>
              )}
            </View>
          </View>
        )}
      </Modal>
    </View>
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
  reelGrid: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  reelThumbCard: { width: GRID_CARD_W, height: 190, borderRadius: 10, overflow: "hidden", borderWidth: 1, position: "relative" },
  reelTopBadge: { position: "absolute", top: 6, left: 6, flexDirection: "row", alignItems: "center", gap: 4, backgroundColor: "rgba(0,0,0,0.55)", paddingHorizontal: 6, paddingVertical: 2, borderRadius: 8 },
  reelBadgeText: { color: "#fff", fontSize: 10, fontWeight: "700" },
  reelBottomOverlay: { position: "absolute", bottom: 0, left: 0, right: 0, padding: 6, backgroundColor: "rgba(0,0,0,0.55)" },
  reelCreatorText: { color: "#fff", fontSize: 11, fontWeight: "700", flexShrink: 1 },
  closeModalBtn: { position: "absolute", top: 44, right: 16, width: 40, height: 40, borderRadius: 20, backgroundColor: "rgba(0,0,0,0.6)", alignItems: "center", justifyContent: "center" },
  modalFooter: { position: "absolute", bottom: 32, left: 16, right: 16, backgroundColor: "rgba(0,0,0,0.5)", padding: 14, borderRadius: 14 },
  useAudioBtn: { marginTop: 10, flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: "#EC4899", paddingHorizontal: 12, paddingVertical: 8, borderRadius: 10, alignSelf: "flex-start" },
});
