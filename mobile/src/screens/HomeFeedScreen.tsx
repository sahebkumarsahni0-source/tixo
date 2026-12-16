import { useFocusEffect, useIsFocused, useNavigation } from "@react-navigation/native";
import React, { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Dimensions, FlatList, RefreshControl, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { useAuth } from "../../App";
import { TixoIcon } from "../components/TixoIcon";
import { VideoCard } from "../components/VideoCard";
import { api } from "../services/api";

const { height } = Dimensions.get("window");

export const HomeFeedScreen: React.FC = () => {
  const nav = useNavigation<any>();
  const isFocused = useIsFocused();
  const { isAuthed, openPhoneLogin } = useAuth();
  const [myUserId, setMyUserId] = useState<string>("");
  const [tab, setTab] = useState<"live" | "foryou">("foryou");
  const [videos, setVideos] = useState<any[]>([]);
  const [liveStreams, setLiveStreams] = useState<any[]>([]);
  const [activeIndex, setActiveIndex] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const [initialLoading, setInitialLoading] = useState(true);

  const loadFeed = async () => {
    setRefreshing(true);
    try {
      if (tab === "foryou") {
        const res = await api.getFeed("foryou");
        setVideos(res.data.results || res.data || []);
      } else {
        const res = await api.getActiveLiveStreams();
        setLiveStreams(res.data.results || res.data || []);
      }
    } catch {}
    setRefreshing(false);
    setInitialLoading(false);
  };

  useEffect(() => {
    if (isAuthed) {
      api.getMe().then((r) => setMyUserId(r.data?.id || "")).catch(() => {});
    } else {
      setMyUserId("");
    }
  }, [isAuthed]);

  useFocusEffect(
    useCallback(() => {
      loadFeed();
    }, [tab])
  );

  return (
    <View style={styles.container}>
      <View style={styles.topBar}>
        <TouchableOpacity
          onPress={() => (isAuthed ? nav.navigate("Upload") : openPhoneLogin())}
          style={styles.topIconBtn}
        >
          <TixoIcon name="plus" size={22} color="#FFFFFF" />
        </TouchableOpacity>

        <View style={styles.tabGroup}>
          <TouchableOpacity onPress={() => setTab("live")} style={styles.tabBtn}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
              <View style={[styles.liveDot, tab === "live" && { backgroundColor: "#EF4444" }]} />
              <Text style={[styles.tabText, tab === "live" && styles.activeTab]}>Live</Text>
            </View>
          </TouchableOpacity>
          <TouchableOpacity onPress={() => setTab("foryou")} style={styles.tabBtn}>
            <Text style={[styles.tabText, tab === "foryou" && styles.activeTab]}>For You</Text>
          </TouchableOpacity>
        </View>

        <TouchableOpacity
          onPress={() => (isAuthed ? nav.navigate("NotificationsModal") : openPhoneLogin())}
          style={styles.topIconBtn}
        >
          <TixoIcon name="bell" size={21} color="#FFFFFF" />
        </TouchableOpacity>
      </View>

      {tab === "foryou" ? (
        <FlatList
          data={videos}
          keyExtractor={(item) => item.id}
          pagingEnabled
          showsVerticalScrollIndicator={false}
          snapToInterval={height - 64}
          decelerationRate="fast"
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={loadFeed} tintColor="#EC4899" progressViewOffset={76} />}
          onMomentumScrollEnd={(e) => {
            const idx = Math.round(e.nativeEvent.contentOffset.y / (height - 64));
            setActiveIndex(idx);
          }}
          windowSize={3}
          initialNumToRender={2}
          maxToRenderPerBatch={2}
          removeClippedSubviews
          renderItem={({ item, index }) => (
            <VideoCard
              item={item}
              isActive={isFocused && index === activeIndex}
              currentUserId={myUserId}
              onRefresh={loadFeed}
            />
          )}
          ListEmptyComponent={
            initialLoading ? (
              <View style={styles.empty}>
                <ActivityIndicator size="large" color="#EC4899" />
                <Text style={styles.emptyText}>Loading Tixo...</Text>
              </View>
            ) : (
              <View style={styles.empty}>
                <TixoIcon name="reels" size={44} color="#64748B" />
                <Text style={styles.emptyText}>No reels yet. Tap + to upload the first reel!</Text>
              </View>
            )
          }
        />
      ) : (
        <View style={styles.liveContainer}>
          <View style={styles.liveHeaderCard}>
            <View style={{ flex: 1 }}>
              <Text style={styles.liveTitle}>Tixo Live Streams</Text>
              <Text style={styles.liveSub}>Watch creators live or start your own stream</Text>
            </View>
            <TouchableOpacity
              onPress={() => (isAuthed ? nav.navigate("LiveStream") : openPhoneLogin())}
              style={styles.goLiveBtn}
            >
              <TixoIcon name="live" size={16} color="#fff" />
              <Text style={styles.goLiveText}>Go Live</Text>
            </TouchableOpacity>
          </View>

          <FlatList
            data={liveStreams}
            keyExtractor={(s) => s.id}
            refreshControl={<RefreshControl refreshing={refreshing} onRefresh={loadFeed} tintColor="#EC4899" progressViewOffset={76} />}
            renderItem={({ item }) => (
              <TouchableOpacity onPress={() => nav.navigate("LiveStream", { stream: item })} style={styles.streamCard}>
                <View style={styles.streamBadge}>
                  <Text style={styles.streamBadgeText}>LIVE • {item.viewer_count || 1}</Text>
                </View>
                <Text style={styles.streamTitle}>{item.title}</Text>
                <Text style={styles.streamHost}>@{item.host?.username}</Text>
              </TouchableOpacity>
            )}
            ListEmptyComponent={
              <View style={styles.emptyLive}>
                <TixoIcon name="live" size={42} color="#64748B" />
                <Text style={styles.emptyText}>No creators are live right now.</Text>
                <TouchableOpacity
                  onPress={() => (isAuthed ? nav.navigate("LiveStream") : openPhoneLogin())}
                  style={[styles.goLiveBtn, { marginTop: 14 }]}
                >
                  <Text style={styles.goLiveText}>Start First Live</Text>
                </TouchableOpacity>
              </View>
            }
          />
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#000" },
  topBar: {
    position: "absolute",
    top: 16,
    left: 14,
    right: 14,
    zIndex: 20,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  topIconBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "rgba(0,0,0,0.4)",
    alignItems: "center",
    justifyContent: "center",
  },
  tabGroup: { flexDirection: "row", alignItems: "center", gap: 22 },
  tabBtn: { paddingVertical: 4 },
  liveDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: "#94A3B8" },
  tabText: { color: "#CBD5E1", fontSize: 16, fontWeight: "700" },
  activeTab: { color: "#fff", borderBottomWidth: 2, borderBottomColor: "#EC4899", paddingBottom: 3 },
  empty: { height: height - 120, justifyContent: "center", alignItems: "center", gap: 10 },
  emptyText: { color: "#94A3B8", fontSize: 14, fontWeight: "600" },
  liveContainer: { flex: 1, backgroundColor: "#09090B", paddingTop: 72, paddingHorizontal: 16 },
  liveHeaderCard: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#18181B",
    padding: 16,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#27272A",
    marginBottom: 16,
  },
  liveTitle: { color: "#fff", fontSize: 17, fontWeight: "800" },
  liveSub: { color: "#94A3B8", fontSize: 12, marginTop: 2 },
  goLiveBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "#EF4444",
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 12,
  },
  goLiveText: { color: "#fff", fontWeight: "800", fontSize: 13 },
  streamCard: {
    backgroundColor: "#18181B",
    padding: 16,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#27272A",
    marginBottom: 12,
  },
  streamBadge: {
    alignSelf: "flex-start",
    backgroundColor: "#EF4444",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    marginBottom: 8,
  },
  streamBadgeText: { color: "#fff", fontSize: 11, fontWeight: "800" },
  streamTitle: { color: "#fff", fontSize: 15, fontWeight: "700" },
  streamHost: { color: "#A1A1AA", fontSize: 13, marginTop: 4 },
  emptyLive: { alignItems: "center", justifyContent: "center", paddingTop: 80, gap: 8 },
});
