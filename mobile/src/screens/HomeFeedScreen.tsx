import { useNavigation } from "@react-navigation/native";
import React, { useEffect, useState } from "react";
import { Dimensions, FlatList, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { VideoCard } from "../components/VideoCard";
import { api } from "../services/api";

const { height } = Dimensions.get("window");

export const HomeFeedScreen: React.FC = () => {
  const nav = useNavigation<any>();
  const [tab, setTab] = useState<"foryou" | "following">("foryou");
  const [videos, setVideos] = useState<any[]>([]);
  const [activeIndex, setActiveIndex] = useState(0);

  const loadFeed = async (selectedTab = tab) => {
    try {
      const res = await api.getFeed(selectedTab);
      setVideos(res.data.results || res.data || []);
    } catch {}
  };

  useEffect(() => {
    loadFeed(tab);
  }, [tab]);

  return (
    <View style={styles.container}>
      <View style={styles.topBar}>
        <TouchableOpacity onPress={() => nav.navigate("LiveStream")}>
          <Text style={styles.livePill}>🔴 LIVE</Text>
        </TouchableOpacity>
        <View style={{ flexDirection: "row", gap: 18 }}>
          <TouchableOpacity onPress={() => setTab("following")}>
            <Text style={[styles.tabText, tab === "following" && styles.activeTab]}>Following</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={() => setTab("foryou")}>
            <Text style={[styles.tabText, tab === "foryou" && styles.activeTab]}>For You</Text>
          </TouchableOpacity>
        </View>
        <TouchableOpacity onPress={() => nav.navigate("Chat")}>
          <Text style={{ color: "#fff", fontSize: 18 }}>💬</Text>
        </TouchableOpacity>
      </View>

      <FlatList
        data={videos}
        keyExtractor={(item) => item.id}
        pagingEnabled
        showsVerticalScrollIndicator={false}
        snapToInterval={height - 70}
        decelerationRate="fast"
        onMomentumScrollEnd={(e) => {
          const idx = Math.round(e.nativeEvent.contentOffset.y / (height - 70));
          setActiveIndex(idx);
        }}
        renderItem={({ item, index }) => <VideoCard item={item} isActive={index === activeIndex} onRefresh={loadFeed} />}
        ListEmptyComponent={
          <View style={styles.empty}>
            <Text style={{ color: "#94a3b8" }}>No videos yet. Upload the first reel!</Text>
          </View>
        }
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#000" },
  topBar: {
    position: "absolute",
    top: 18,
    left: 16,
    right: 16,
    zIndex: 10,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  livePill: { color: "#fff", backgroundColor: "#EF4444", paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12, fontWeight: "800", fontSize: 12 },
  tabText: { color: "#94a3b8", fontSize: 16, fontWeight: "700" },
  activeTab: { color: "#fff", borderBottomWidth: 2, borderBottomColor: "#EC4899", paddingBottom: 2 },
  empty: { height: height - 100, justifyContent: "center", alignItems: "center" },
});
