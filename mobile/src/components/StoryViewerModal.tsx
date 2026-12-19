import React, { useEffect, useRef, useState } from "react";
import {
  Alert,
  Dimensions,
  FlatList,
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  Share,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import Video from "react-native-video";
import { api } from "../services/api";
import { BlueTickBadge } from "./BlueTickBadge";
import { TixoIcon } from "./TixoIcon";

const { width: W, height: H } = Dimensions.get("window");
const QUICK_EMOJIS = ["❤️", "🔥", "😂", "😍", "👏", "😮"];

interface Props {
  visible: boolean;
  groups: any[];
  initialGroupIndex: number;
  currentUserId?: string;
  isAuthed: boolean;
  onRequireLogin: () => void;
  onClose: () => void;
  onStoryChanged?: () => void;
}

const timeAgo = (iso?: string) => {
  if (!iso) return "";
  const s = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (s < 60) return "Just now";
  if (s < 3600) return `${Math.floor(s / 60)}m`;
  if (s < 86400) return `${Math.floor(s / 3600)}h`;
  return `${Math.floor(s / 86400)}d`;
};

export const StoryViewerModal: React.FC<Props> = ({
  visible,
  groups,
  initialGroupIndex,
  currentUserId,
  isAuthed,
  onRequireLogin,
  onClose,
  onStoryChanged,
}) => {
  const [groupIdx, setGroupIdx] = useState(initialGroupIndex);
  const [storyIdx, setStoryIdx] = useState(0);
  const [paused, setPaused] = useState(false);
  const [progress, setProgress] = useState(0);
  const [liked, setLiked] = useState(false);
  const [replyText, setReplyText] = useState("");
  const [sendingReply, setSendingReply] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [viewersOpen, setViewersOpen] = useState(false);
  const [viewers, setViewers] = useState<any[]>([]);
  const [videoDurationMs, setVideoDurationMs] = useState(0);
  const timerRef = useRef<any>(null);

  const activeGroup = groups[groupIdx];
  const stories = activeGroup?.stories || [];
  const story = stories[storyIdx];
  const isOwner = !!currentUserId && String(activeGroup?.user?.id) === String(currentUserId);

  useEffect(() => {
    if (visible) {
      setGroupIdx(Math.max(0, Math.min(initialGroupIndex, groups.length - 1)));
      setStoryIdx(0);
      setProgress(0);
      setPaused(false);
      setMenuOpen(false);
      setViewersOpen(false);
      setReplyText("");
    }
  }, [visible, initialGroupIndex]);

  useEffect(() => {
    if (!visible || !story) return;
    setProgress(0);
    setVideoDurationMs(0);
    setLiked(!!story.is_liked);
    if (isAuthed && !isOwner) {
      api.markStoryViewed(story.id).catch(() => {});
    }
  }, [visible, story?.id]);

  const goNext = () => {
    if (storyIdx < stories.length - 1) {
      setStoryIdx((i) => i + 1);
    } else if (groupIdx < groups.length - 1) {
      setGroupIdx((g) => g + 1);
      setStoryIdx(0);
    } else {
      onClose();
    }
  };

  const goPrev = () => {
    if (storyIdx > 0) {
      setStoryIdx((i) => i - 1);
    } else if (groupIdx > 0) {
      const prevG = groups[groupIdx - 1];
      setGroupIdx((g) => g - 1);
      setStoryIdx(Math.max(0, (prevG?.stories?.length || 1) - 1));
    }
  };

  const durationMs =
    story?.story_type === "video"
      ? Math.min(60000, videoDurationMs || (story?.duration_seconds || 15) * 1000)
      : (story?.duration_seconds || 5) * 1000;

  useEffect(() => {
    if (!visible || !story || paused || menuOpen || viewersOpen) return;
    const stepMs = 50;
    timerRef.current = setInterval(() => {
      setProgress((p) => {
        const next = p + stepMs / durationMs;
        if (next >= 1) {
          clearInterval(timerRef.current);
          setTimeout(goNext, 0);
          return 1;
        }
        return next;
      });
    }, stepMs);
    return () => clearInterval(timerRef.current);
  }, [visible, story?.id, paused, menuOpen, viewersOpen, durationMs, groupIdx, storyIdx]);

  const handleLike = async () => {
    if (!isAuthed) return onRequireLogin();
    if (!story) return;
    try {
      const res = await api.toggleStoryLike(story.id);
      setLiked(!!res.data?.liked);
    } catch {}
  };

  const handleReact = async (emoji: string) => {
    if (!isAuthed) return onRequireLogin();
    if (!story) return;
    try {
      await api.reactToStory(story.id, emoji);
      Alert.alert("Sent", `Reacted ${emoji} to story`);
    } catch {}
  };

  const handleReply = async () => {
    if (!isAuthed) return onRequireLogin();
    const txt = replyText.trim();
    if (!txt || !story) return;
    setSendingReply(true);
    try {
      await api.replyToStory(story.id, txt);
      setReplyText("");
      Alert.alert("Sent", "Your reply was delivered to their messages!");
    } catch {
      Alert.alert("Error", "Could not send reply.");
    } finally {
      setSendingReply(false);
    }
  };

  const handleShare = async () => {
    if (!story) return;
    try {
      await Share.share({
        message: `Check out @${activeGroup?.user?.username}'s story on TIXO! ${story.caption || ""}`,
      });
    } catch {}
  };

  const openViewers = async () => {
    if (!story) return;
    setViewersOpen(true);
    setMenuOpen(false);
    try {
      const res = await api.getStoryViewers(story.id);
      setViewers(res.data?.viewers || []);
    } catch {
      setViewers([]);
    }
  };

  const handleArchive = async () => {
    if (!story) return;
    try {
      await api.archiveStory(story.id);
      setMenuOpen(false);
      Alert.alert("Archived", "Story saved to your private archive.");
    } catch {}
  };

  const handleDelete = async () => {
    if (!story) return;
    try {
      await api.deleteStory(story.id);
      setMenuOpen(false);
      onStoryChanged?.();
      if (stories.length <= 1) onClose();
      else setStoryIdx(0);
    } catch {
      Alert.alert("Error", "Failed to delete story.");
    }
  };

  if (!visible || !story) return null;

  const media = story.media_items?.[0];
  const mediaUrl = media?.url || media?.media_url || "";
  const style = story.style_data || {};
  const music = story.music_data || {};
  const bgColor = style.bgColor || "#1E1B4B";

  return (
    <Modal visible={visible} animationType="fade" statusBarTranslucent onRequestClose={onClose}>
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        style={[styles.root, { backgroundColor: bgColor }]}
      >
        <StatusBar barStyle="light-content" backgroundColor="transparent" translucent />

        {/* Media Layer */}
        {story.story_type === "video" && mediaUrl ? (
          <Video
            source={{ uri: mediaUrl }}
            style={StyleSheet.absoluteFillObject}
            resizeMode="contain"
            paused={paused || menuOpen || viewersOpen}
            repeat={false}
            onLoad={(d: any) => {
              if (d?.duration) setVideoDurationMs(Math.min(60000, d.duration * 1000));
            }}
          />
        ) : story.story_type === "collage" && (story.media_items || []).length > 1 ? (
          <View style={styles.collageGrid}>
            {(story.media_items || []).slice(0, 6).map((m: any, i: number) => (
              <Image
                key={String(m.id || i)}
                source={{ uri: m.url || m.media_url }}
                style={{ width: "49%", height: story.media_items.length <= 2 ? "100%" : "49%", borderRadius: 8 }}
                resizeMode="cover"
              />
            ))}
          </View>
        ) : mediaUrl ? (
          <Image source={{ uri: mediaUrl }} style={StyleSheet.absoluteFillObject} resizeMode="contain" />
        ) : (
          <View style={[styles.textStoryBg, { backgroundColor: bgColor }]}>
            <Text
              style={{
                color: style.textColor || "#FFFFFF",
                fontSize: style.fontSize || 28,
                fontWeight: style.bold === false ? "500" : "800",
                fontStyle: style.italic ? "italic" : "normal",
                textAlign: style.align || "center",
                paddingHorizontal: 28,
              }}
            >
              {story.text_content || story.caption}
            </Text>
          </View>
        )}

        {/* Filter tint overlay */}
        {!!style.filterTint && (
          <View pointerEvents="none" style={[StyleSheet.absoluteFillObject, { backgroundColor: style.filterTint }]} />
        )}

        {/* Overlay Text Sticker for photo/video/collage stories */}
        {story.story_type !== "text" && !!story.text_content && (
          <View pointerEvents="none" style={styles.overlayTextWrap}>
            <Text
              style={[
                styles.overlayText,
                {
                  color: style.textColor || "#FFFFFF",
                  backgroundColor: style.textBg || "rgba(0,0,0,0.45)",
                  fontSize: style.fontSize || 20,
                },
              ]}
            >
              {story.text_content}
            </Text>
          </View>
        )}

        {/* Location & Music Stickers */}
        <View pointerEvents="none" style={styles.stickersColumn}>
          {!!music?.title && (
            <View style={styles.stickerPill}>
              <TixoIcon name="music" size={12} color="#F472B6" />
              <Text style={styles.stickerText}>{music.title}{music.artist ? ` • ${music.artist}` : ""}</Text>
            </View>
          )}
          {!!story.location && (
            <View style={styles.stickerPill}>
              <TixoIcon name="pin" size={12} color="#38BDF8" />
              <Text style={styles.stickerText}>{story.location}</Text>
            </View>
          )}
          {Array.isArray(style.stickers) &&
            style.stickers.map((st: string, idx: number) => (
              <View key={idx} style={styles.stickerPill}>
                <Text style={styles.stickerText}>{st}</Text>
              </View>
            ))}
        </View>

        {/* Tap / Hold Navigation Layer */}
        <View style={styles.touchRow}>
          <Pressable
            style={{ flex: 0.35 }}
            onPress={goPrev}
            onLongPress={() => setPaused(true)}
            onPressOut={() => setPaused(false)}
          />
          <Pressable
            style={{ flex: 0.65 }}
            onPress={goNext}
            onLongPress={() => setPaused(true)}
            onPressOut={() => setPaused(false)}
          />
        </View>

        {/* Top Progress Bars + User Header */}
        <View style={styles.topArea}>
          <View style={styles.progressRow}>
            {stories.map((s: any, i: number) => (
              <View key={String(s.id || i)} style={styles.progressTrack}>
                <View
                  style={[
                    styles.progressFill,
                    { width: i < storyIdx ? "100%" : i === storyIdx ? `${Math.min(100, progress * 100)}%` : "0%" },
                  ]}
                />
              </View>
            ))}
          </View>

          <View style={styles.headerRow}>
            <View style={{ flexDirection: "row", alignItems: "center", flex: 1 }}>
              {activeGroup?.user?.avatar_url ? (
                <Image source={{ uri: activeGroup.user.avatar_url }} style={styles.avatar} />
              ) : (
                <View style={[styles.avatar, { backgroundColor: "#EC4899", alignItems: "center", justifyContent: "center" }]}>
                  <Text style={{ color: "#fff", fontWeight: "800" }}>
                    {(activeGroup?.user?.username?.[0] || "T").toUpperCase()}
                  </Text>
                </View>
              )}
              <Text style={styles.username} numberOfLines={1}>
                @{activeGroup?.user?.username}
              </Text>
              <BlueTickBadge visible={activeGroup?.user?.is_verified_blue_tick} tier={activeGroup?.user?.verification_tier} />
              <Text style={styles.timeText}>{timeAgo(story.created_at)}</Text>
            </View>
            <TouchableOpacity onPress={() => setMenuOpen(true)} style={styles.headerIcon}>
              <TixoIcon name="more" size={20} color="#fff" />
            </TouchableOpacity>
            <TouchableOpacity onPress={onClose} style={styles.headerIcon}>
              <TixoIcon name="close" size={22} color="#fff" />
            </TouchableOpacity>
          </View>
        </View>

        {/* Bottom Controls */}
        <View style={styles.bottomArea}>
          {isOwner ? (
            <TouchableOpacity onPress={openViewers} style={styles.viewersBar}>
              <TixoIcon name="eye" size={18} color="#fff" />
              <Text style={{ color: "#fff", fontWeight: "700", marginLeft: 8 }}>
                {story.views_count || 0} viewers • {story.likes_count || 0} likes
              </Text>
            </TouchableOpacity>
          ) : (
            <>
              <View style={styles.emojiRow}>
                {QUICK_EMOJIS.map((em) => (
                  <TouchableOpacity key={em} onPress={() => handleReact(em)} style={styles.emojiBtn}>
                    <Text style={{ fontSize: 18 }}>{em}</Text>
                  </TouchableOpacity>
                ))}
              </View>
              <View style={styles.replyRow}>
                <TextInput
                  value={replyText}
                  onChangeText={setReplyText}
                  onFocus={() => setPaused(true)}
                  onBlur={() => setPaused(false)}
                  placeholder={`Reply to @${activeGroup?.user?.username}...`}
                  placeholderTextColor="rgba(255,255,255,0.65)"
                  style={styles.replyInput}
                  returnKeyType="send"
                  onSubmitEditing={handleReply}
                />
                {replyText.trim().length > 0 && (
                  <TouchableOpacity onPress={handleReply} disabled={sendingReply} style={styles.roundBtn}>
                    <TixoIcon name="send" size={18} color="#EC4899" />
                  </TouchableOpacity>
                )}
                <TouchableOpacity onPress={handleLike} style={styles.roundBtn}>
                  <TixoIcon name={liked ? "heart-filled" : "heart"} size={23} color={liked ? "#EF4444" : "#fff"} />
                </TouchableOpacity>
                {story.allow_sharing !== false && (
                  <TouchableOpacity onPress={handleShare} style={styles.roundBtn}>
                    <TixoIcon name="share" size={21} color="#fff" />
                  </TouchableOpacity>
                )}
              </View>
            </>
          )}
        </View>

        {/* 3-Dot Menu Modal */}
        <Modal visible={menuOpen} transparent animationType="fade" onRequestClose={() => setMenuOpen(false)}>
          <Pressable style={styles.sheetBackdrop} onPress={() => setMenuOpen(false)}>
            <View style={styles.sheet}>
              {isOwner ? (
                <>
                  <TouchableOpacity onPress={openViewers} style={styles.sheetBtn}>
                    <Text style={styles.sheetText}>View Viewers ({story.views_count || 0})</Text>
                  </TouchableOpacity>
                  <TouchableOpacity onPress={handleArchive} style={styles.sheetBtn}>
                    <Text style={styles.sheetText}>Save to Archive</Text>
                  </TouchableOpacity>
                  <TouchableOpacity onPress={handleDelete} style={styles.sheetBtn}>
                    <Text style={[styles.sheetText, { color: "#EF4444" }]}>Delete Story</Text>
                  </TouchableOpacity>
                </>
              ) : (
                <TouchableOpacity
                  onPress={() => {
                    setMenuOpen(false);
                    Alert.alert("Reported", "Thank you. Our team will review this story.");
                  }}
                  style={styles.sheetBtn}
                >
                  <Text style={[styles.sheetText, { color: "#EF4444" }]}>Report Story</Text>
                </TouchableOpacity>
              )}
              <TouchableOpacity onPress={() => setMenuOpen(false)} style={styles.sheetBtn}>
                <Text style={[styles.sheetText, { color: "#94A3B8" }]}>Cancel</Text>
              </TouchableOpacity>
            </View>
          </Pressable>
        </Modal>

        {/* Viewers List Modal (Creator) */}
        <Modal visible={viewersOpen} transparent animationType="slide" onRequestClose={() => setViewersOpen(false)}>
          <Pressable style={styles.sheetBackdrop} onPress={() => setViewersOpen(false)}>
            <View style={[styles.sheet, { maxHeight: "65%" }]}>
              <Text style={{ color: "#fff", fontSize: 16, fontWeight: "800", marginBottom: 12 }}>
                Story Viewers ({viewers.length})
              </Text>
              <FlatList
                data={viewers}
                keyExtractor={(v) => String(v.id)}
                ListEmptyComponent={<Text style={{ color: "#94A3B8", paddingVertical: 20 }}>No viewers yet.</Text>}
                renderItem={({ item }) => (
                  <View style={{ flexDirection: "row", alignItems: "center", paddingVertical: 10 }}>
                    {item.avatar_url ? (
                      <Image source={{ uri: item.avatar_url }} style={{ width: 38, height: 38, borderRadius: 19, marginRight: 10 }} />
                    ) : (
                      <View style={{ width: 38, height: 38, borderRadius: 19, backgroundColor: "#334155", marginRight: 10, alignItems: "center", justifyContent: "center" }}>
                        <Text style={{ color: "#fff", fontWeight: "700" }}>{(item.username?.[0] || "T").toUpperCase()}</Text>
                      </View>
                    )}
                    <View style={{ flex: 1 }}>
                      <Text style={{ color: "#fff", fontWeight: "700" }}>@{item.username}</Text>
                      <Text style={{ color: "#94A3B8", fontSize: 11 }}>{timeAgo(item.viewed_at)}</Text>
                    </View>
                    {item.is_like && <Text style={{ fontSize: 16, marginRight: 6 }}>❤️</Text>}
                    {!!item.emoji && <Text style={{ fontSize: 16 }}>{item.emoji}</Text>}
                  </View>
                )}
              />
            </View>
          </Pressable>
        </Modal>
      </KeyboardAvoidingView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: "space-between" },
  collageGrid: { ...StyleSheet.absoluteFillObject, flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", alignContent: "space-between", padding: 4 },
  textStoryBg: { ...StyleSheet.absoluteFillObject, alignItems: "center", justifyContent: "center" },
  touchRow: { ...StyleSheet.absoluteFillObject, flexDirection: "row", zIndex: 2 },
  overlayTextWrap: { position: "absolute", top: "38%", left: 20, right: 20, alignItems: "center", zIndex: 3 },
  overlayText: { fontWeight: "800", textAlign: "center", paddingHorizontal: 14, paddingVertical: 8, borderRadius: 12, overflow: "hidden" },
  stickersColumn: { position: "absolute", bottom: 130, left: 16, gap: 6, zIndex: 3 },
  stickerPill: { flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: "rgba(0,0,0,0.62)", paddingHorizontal: 12, paddingVertical: 6, borderRadius: 16 },
  stickerText: { color: "#fff", fontSize: 12, fontWeight: "700" },
  topArea: { paddingTop: Platform.OS === "android" ? 42 : 52, paddingHorizontal: 12, zIndex: 5 },
  progressRow: { flexDirection: "row", gap: 4, marginBottom: 10 },
  progressTrack: { flex: 1, height: 2.5, backgroundColor: "rgba(255,255,255,0.3)", borderRadius: 2, overflow: "hidden" },
  progressFill: { height: "100%", backgroundColor: "#FFFFFF" },
  headerRow: { flexDirection: "row", alignItems: "center" },
  avatar: { width: 34, height: 34, borderRadius: 17, marginRight: 8, borderWidth: 1.5, borderColor: "#EC4899" },
  username: { color: "#fff", fontWeight: "800", fontSize: 14, marginRight: 6 },
  timeText: { color: "rgba(255,255,255,0.72)", fontSize: 12, marginLeft: 4 },
  headerIcon: { padding: 6, marginLeft: 4 },
  bottomArea: { paddingHorizontal: 14, paddingBottom: 24, zIndex: 5 },
  viewersBar: { flexDirection: "row", alignItems: "center", justifyContent: "center", backgroundColor: "rgba(0,0,0,0.55)", paddingVertical: 12, borderRadius: 22 },
  emojiRow: { flexDirection: "row", justifyContent: "space-around", marginBottom: 10 },
  emojiBtn: { backgroundColor: "rgba(0,0,0,0.45)", width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center" },
  replyRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  replyInput: { flex: 1, borderWidth: 1, borderColor: "rgba(255,255,255,0.45)", borderRadius: 24, paddingHorizontal: 16, paddingVertical: 10, color: "#fff", backgroundColor: "rgba(0,0,0,0.35)" },
  roundBtn: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center" },
  sheetBackdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.55)", justifyContent: "flex-end" },
  sheet: { backgroundColor: "#18181B", borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 18 },
  sheetBtn: { paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: "rgba(255,255,255,0.08)", alignItems: "center" },
  sheetText: { color: "#fff", fontWeight: "700", fontSize: 15 },
});
