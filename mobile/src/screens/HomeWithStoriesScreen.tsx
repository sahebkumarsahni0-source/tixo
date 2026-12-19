import { useFocusEffect, useIsFocused, useNavigation } from "@react-navigation/native";
import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Dimensions,
  FlatList,
  Image,
  Platform,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { useAuth, useAppTheme } from "../../App";
import { StoryCreatorModal } from "../components/StoryCreatorModal";
import { StoryViewerModal } from "../components/StoryViewerModal";
import { TixoIcon } from "../components/TixoIcon";
import { VideoCard } from "../components/VideoCard";
import { api } from "../services/api";

const { height } = Dimensions.get("window");
const HEADER_HEIGHT = Platform.OS === "android" ? 210 : 222;
const CARD_HEIGHT = height - HEADER_HEIGHT - 62;

export const HomeWithStoriesScreen: React.FC = () => {
  const nav = useNavigation<any>();
  const isFocused = useIsFocused();
  const { isAuthed, openPhoneLogin } = useAuth();
  const { theme } = useAppTheme();

  const [myUser, setMyUser] = useState<any>(null);
  const [feedTab, setFeedTab] = useState<"foryou" | "following">("foryou");
  const [videos, setVideos] = useState<any[]>([]);
  const [storyGroups, setStoryGroups] = useState<any[]>([]);
  const [myStoryGroup, setMyStoryGroup] = useState<any>(null);
  const [unreadCount, setUnreadCount] = useState(0);
  const [activeIndex, setActiveIndex] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const [initialLoading, setInitialLoading] = useState(true);

  const [viewerOpen, setViewerOpen] = useState(false);
  const [viewerIdx, setViewerIdx] = useState(0);
  const [creatorOpen, setCreatorOpen] = useState(false);

  const loadAll = async () => {
    setRefreshing(true);
    try {
      const [feedRes, storyRes] = await Promise.all([
        api.getFeed(feedTab),
        api.getStoriesFeed().catch(() => ({ data: { my_story: null, groups: [] } })),
      ]);
      setVideos(feedRes.data?.results || feedRes.data || []);
      const sData = storyRes.data || {};
      setMyStoryGroup(sData.my_story || null);
      setStoryGroups(Array.isArray(sData.groups) ? sData.groups : []);
    } catch {}

    if (isAuthed) {
      api
        .getNotifications()
        .then((r) => {
          const list = r.data?.results || r.data || [];
          setUnreadCount(list.filter((n: any) => !n.is_read).length);
        })
        .catch(() => {});
    } else {
      setUnreadCount(0);
    }

    setRefreshing(false);
    setInitialLoading(false);
  };

  useEffect(() => {
    if (isAuthed) {
      api.getMe().then((r) => setMyUser(r.data || null)).catch(() => {});
    } else {
      setMyUser(null);
    }
  }, [isAuthed]);

  useFocusEffect(
    useCallback(() => {
      loadAll();
    }, [feedTab, isAuthed])
  );

  const openYourStory = () => {
    if (!isAuthed) return openPhoneLogin();
    if (myStoryGroup?.stories?.length > 0) {
      const idx = storyGroups.findIndex((g) => g.is_me);
      setViewerIdx(idx >= 0 ? idx : 0);
      setViewerOpen(true);
    } else {
      setCreatorOpen(true);
    }
  };

  const openStoryGroup = (group: any) => {
    const idx = storyGroups.findIndex((g) => String(g.user?.id) === String(group.user?.id));
    if (idx >= 0) {
      setViewerIdx(idx);
      setViewerOpen(true);
    }
  };

  const otherGroups = storyGroups.filter((g) => !g.is_me);
  const myAvatar = myUser?.avatar_url || myUser?.avatar || "";
  const hasMyStory = (myStoryGroup?.stories?.length || 0) > 0;

  return (
    <View style={[styles.root, { backgroundColor: theme.bg }]}>
      {/* Top Header: TIXO Logo | Search | Notification Bell */}
      <View style={[styles.header, { backgroundColor: theme.card, borderBottomColor: theme.border }]}>
        <View style={styles.brandRow}>
          <View style={styles.logoDot} />
          <Text style={[styles.brandText, { color: theme.text }]}>TIXO</Text>
        </View>
        <View style={styles.headerActions}>
          <TouchableOpacity onPress={() => nav.navigate("Explore")} style={styles.iconBtn}>
            <TixoIcon name="search" size={22} color={theme.text} />
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => (isAuthed ? nav.navigate("NotificationsModal") : openPhoneLogin())}
            style={styles.iconBtn}
          >
            <TixoIcon name="bell" size={22} color={theme.text} />
            {unreadCount > 0 && (
              <View style={styles.badge}>
                <Text style={styles.badgeText}>{unreadCount > 9 ? "9+" : unreadCount}</Text>
              </View>
            )}
          </TouchableOpacity>
        </View>
      </View>

      {/* Story Row */}
      <View style={[styles.storyBar, { backgroundColor: theme.card, borderBottomColor: theme.border }]}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.storyScroll}>
          {/* Your Story */}
          <View style={styles.storyItem}>
            <TouchableOpacity onPress={openYourStory} activeOpacity={0.85}>
              <View style={[styles.storyRing, hasMyStory ? styles.ringUnseen : styles.ringOwn]}>
                {myAvatar ? (
                  <Image source={{ uri: myAvatar }} style={[styles.storyAvatar, { borderColor: theme.card }]} />
                ) : (
                  <View style={[styles.storyAvatar, styles.avatarFallback, { borderColor: theme.card }]}>
                    <Text style={styles.avatarInitial}>{(myUser?.username?.[0] || "T").toUpperCase()}</Text>
                  </View>
                )}
              </View>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => (isAuthed ? setCreatorOpen(true) : openPhoneLogin())}
              style={[styles.plusBadge, { borderColor: theme.card }]}
            >
              <TixoIcon name="plus" size={12} color="#fff" strokeWidth={3} />
            </TouchableOpacity>
            <Text numberOfLines={1} style={[styles.storyName, { color: theme.text }]}>Your Story</Text>
          </View>

          {/* Followed & Recommended Stories */}
          {otherGroups.map((g) => {
            const avatar = g.user?.avatar_url || "";
            return (
              <TouchableOpacity
                key={String(g.user?.id)}
                onPress={() => openStoryGroup(g)}
                activeOpacity={0.85}
                style={styles.storyItem}
              >
                <View style={[styles.storyRing, g.has_unseen ? styles.ringUnseen : styles.ringViewed]}>
                  {avatar ? (
                    <Image source={{ uri: avatar }} style={[styles.storyAvatar, { borderColor: theme.card }]} />
                  ) : (
                    <View style={[styles.storyAvatar, styles.avatarFallback, { borderColor: theme.card }]}>
                      <Text style={styles.avatarInitial}>{(g.user?.username?.[0] || "T").toUpperCase()}</Text>
                    </View>
                  )}
                </View>
                {g.has_unseen && <View style={styles.unseenDot} />}
                <Text numberOfLines={1} style={[styles.storyName, { color: theme.text }]}>
                  {g.user?.username || "creator"}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>

      {/* For You | Following Tabs */}
      <View style={[styles.tabsRow, { backgroundColor: theme.card, borderBottomColor: theme.border }]}>
        <TouchableOpacity
          onPress={() => {
            setFeedTab("foryou");
            setActiveIndex(0);
          }}
          style={[styles.tabBtn, feedTab === "foryou" && styles.tabBtnActive]}
        >
          <Text style={[styles.tabLabel, { color: feedTab === "foryou" ? "#EC4899" : theme.subtext }]}>For You</Text>
        </TouchableOpacity>
        <TouchableOpacity
          onPress={() => {
            setFeedTab("following");
            setActiveIndex(0);
          }}
          style={[styles.tabBtn, feedTab === "following" && styles.tabBtnActive]}
        >
          <Text style={[styles.tabLabel, { color: feedTab === "following" ? "#EC4899" : theme.subtext }]}>Following</Text>
        </TouchableOpacity>
      </View>

      {/* Same Crisp Reels Cards Feed */}
      <View style={{ flex: 1, backgroundColor: "#000" }}>
        <FlatList
          data={videos}
          keyExtractor={(item) => String(item.id)}
          pagingEnabled
          showsVerticalScrollIndicator={false}
          snapToInterval={CARD_HEIGHT}
          decelerationRate="fast"
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={loadAll} tintColor="#EC4899" />}
          onMomentumScrollEnd={(e) => {
            const idx = Math.max(0, Math.round(e.nativeEvent.contentOffset.y / CARD_HEIGHT));
            setActiveIndex(idx);
          }}
          windowSize={3}
          initialNumToRender={2}
          maxToRenderPerBatch={2}
          renderItem={({ item, index }) => (
            <View style={{ height: CARD_HEIGHT, overflow: "hidden" }}>
              <VideoCard
                item={item}
                isActive={isFocused && !viewerOpen && !creatorOpen && index === activeIndex}
                currentUserId={myUser?.id}
                onRefresh={loadAll}
              />
            </View>
          )}
          ListEmptyComponent={
            initialLoading ? (
              <View style={[styles.empty, { height: CARD_HEIGHT }]}>
                <ActivityIndicator size="large" color="#EC4899" />
                <Text style={styles.emptyText}>Loading TIXO...</Text>
              </View>
            ) : (
              <View style={[styles.empty, { height: CARD_HEIGHT }]}>
                <TixoIcon name="reels" size={44} color="#64748B" />
                <Text style={styles.emptyText}>
                  {feedTab === "following" ? "Follow creators to see their posts here." : "No reels yet."}
                </Text>
              </View>
            )
          }
        />
      </View>

      <StoryViewerModal
        visible={viewerOpen}
        groups={storyGroups}
        initialGroupIndex={viewerIdx}
        currentUserId={myUser?.id}
        isAuthed={isAuthed}
        onRequireLogin={openPhoneLogin}
        onClose={() => {
          setViewerOpen(false);
          loadAll();
        }}
        onStoryChanged={loadAll}
      />

      <StoryCreatorModal
        visible={creatorOpen}
        onClose={() => setCreatorOpen(false)}
        onPublished={loadAll}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingTop: Platform.OS === "android" ? 36 : 48,
    paddingHorizontal: 16,
    paddingBottom: 10,
    borderBottomWidth: 0.5,
  },
  brandRow: { flexDirection: "row", alignItems: "center", gap: 7 },
  logoDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: "#EC4899" },
  brandText: { fontSize: 23, fontWeight: "900", letterSpacing: 1.4 },
  headerActions: { flexDirection: "row", alignItems: "center", gap: 6 },
  iconBtn: { padding: 7, position: "relative" },
  badge: {
    position: "absolute",
    top: 2,
    right: 2,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: "#EF4444",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 3,
  },
  badgeText: { color: "#fff", fontSize: 9, fontWeight: "900" },
  storyBar: { paddingVertical: 10, borderBottomWidth: 0.5 },
  storyScroll: { paddingHorizontal: 12, gap: 12, alignItems: "center" },
  storyItem: { width: 68, alignItems: "center", position: "relative" },
  storyRing: { width: 62, height: 62, borderRadius: 31, padding: 2.5, alignItems: "center", justifyContent: "center" },
  ringUnseen: { borderWidth: 2.5, borderColor: "#EC4899", backgroundColor: "#9333EA" },
  ringViewed: { borderWidth: 2, borderColor: "#64748B" },
  ringOwn: { borderWidth: 1.5, borderColor: "#334155" },
  storyAvatar: { width: "100%", height: "100%", borderRadius: 29, borderWidth: 2 },
  avatarFallback: { backgroundColor: "#1E1B4B", alignItems: "center", justifyContent: "center" },
  avatarInitial: { color: "#fff", fontSize: 20, fontWeight: "800" },
  plusBadge: {
    position: "absolute",
    right: 4,
    bottom: 18,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: "#EC4899",
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
  },
  unseenDot: {
    position: "absolute",
    right: 6,
    top: 4,
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: "#F97316",
    borderWidth: 1.5,
    borderColor: "#fff",
  },
  storyName: { fontSize: 11, fontWeight: "600", marginTop: 4, maxWidth: 66 },
  tabsRow: { flexDirection: "row", borderBottomWidth: 0.5 },
  tabBtn: { flex: 1, paddingVertical: 10, alignItems: "center", borderBottomWidth: 2, borderBottomColor: "transparent" },
  tabBtnActive: { borderBottomColor: "#EC4899" },
  tabLabel: { fontSize: 13.5, fontWeight: "800" },
  empty: { alignItems: "center", justifyContent: "center", paddingHorizontal: 24 },
  emptyText: { color: "#94A3B8", marginTop: 10, fontSize: 14, textAlign: "center" },
});
