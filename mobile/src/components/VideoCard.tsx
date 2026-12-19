import { useIsFocused, useNavigation } from "@react-navigation/native";
import React, { useState } from "react";
import {
  Alert,
  Dimensions,
  Image,
  Linking,
  Modal,
  Share,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import Video from "react-native-video";
import { useAuth } from "../../App";
import { api, API_BASE_URL } from "../services/api";
import { BlueTickBadge } from "./BlueTickBadge";
import { TixoIcon } from "./TixoIcon";

const { height, width } = Dimensions.get("window");

interface Props {
  item: any;
  isActive: boolean;
  currentUserId?: string;
  onRefresh?: () => void;
}

const FILTER_TINTS: Record<string, string> = {
  normal: "transparent",
  warm: "rgba(245, 158, 11, 0.14)",
  cool: "rgba(59, 130, 246, 0.14)",
  vivid: "rgba(236, 72, 153, 0.12)",
  bw: "rgba(15, 23, 42, 0.35)",
};

export const VideoCard: React.FC<Props> = ({ item, isActive, currentUserId, onRefresh }) => {
  const nav = useNavigation<any>();
  const isFocused = useIsFocused();
  const shouldPlay = isActive && isFocused;
  const { isAuthed, openPhoneLogin } = useAuth();
  const [liked, setLiked] = useState(!!item.is_liked);
  const [likesCount, setLikesCount] = useState(item.likes_count || 0);
  const [reposted, setReposted] = useState(!!item.is_reposted);
  const [repostsCount, setRepostsCount] = useState(item.reposts_count || 0);
  const [saved, setSaved] = useState(!!item.is_saved);
  const [following, setFollowing] = useState(!!item.creator?.is_following);
  const [captionExpanded, setCaptionExpanded] = useState(false);
  const [giftOpen, setGiftOpen] = useState(false);
  const [giftCoins, setGiftCoins] = useState("10");
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [comments, setComments] = useState<any[]>([]);
  const [newComment, setNewComment] = useState("");
  const [replyTarget, setReplyTarget] = useState<{ id: string; username: string } | null>(null);
  const [expandedReplies, setExpandedReplies] = useState<Record<string, boolean>>({});

  const formatAgo = (iso?: string) => {
    if (!iso) return "";
    const diff = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
    if (diff < 60) return "now";
    if (diff < 3600) return `${Math.floor(diff / 60)}m`;
    if (diff < 86400) return `${Math.floor(diff / 3600)}h`;
    return `${Math.floor(diff / 86400)}d`;
  };

  const handleCommentLike = async (commentId: string) => {
    if (!isAuthed) return openPhoneLogin();
    try {
      const res = await api.toggleCommentLike(commentId);
      setComments((prev) =>
        prev.map((c) => {
          if (c.id === commentId) return { ...c, is_liked: res.data.liked, likes_count: res.data.likes_count };
          if (c.replies?.length) {
            return {
              ...c,
              replies: c.replies.map((r: any) =>
                r.id === commentId ? { ...r, is_liked: res.data.liked, likes_count: res.data.likes_count } : r
              ),
            };
          }
          return c;
        })
      );
    } catch {}
  };
  const [moreOpen, setMoreOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [shareFriends, setShareFriends] = useState<any[]>([]);
  const [shareSearch, setShareSearch] = useState("");
  const [selectedFriends, setSelectedFriends] = useState<string[]>([]);
  const [sendingReel, setSendingReel] = useState(false);
  const [creatorProfileOpen, setCreatorProfileOpen] = useState(false);
  const [creatorProfile, setCreatorProfile] = useState<any>(null);
  const [creatorReels, setCreatorReels] = useState<any[]>([]);
  const [creatorLoading, setCreatorLoading] = useState(false);
  const [previewReelUri, setPreviewReelUri] = useState<string | null>(null);

  const openCreatorProfile = async () => {
    const uname = item.creator?.username;
    if (!uname) return;
    if (isOwnReel) {
      try {
        nav.navigate("Profile");
      } catch {}
      return;
    }
    setCreatorProfileOpen(true);
    setCreatorProfile(item.creator || null);
    setCreatorLoading(true);
    try {
      const [profRes, reelsRes] = await Promise.all([
        api.getPublicProfile(uname),
        api.getProfileReelsTab(uname, "reels"),
      ]);
      setCreatorProfile(profRes.data);
      if (typeof profRes.data?.is_following === "boolean") {
        setFollowing(profRes.data.is_following);
      }
      setCreatorReels(Array.isArray(reelsRes.data) ? reelsRes.data : reelsRes.data?.results || []);
    } catch {} finally {
      setCreatorLoading(false);
    }
  };

  const messageCreator = async () => {
    if (!isAuthed) {
      setCreatorProfileOpen(false);
      return openPhoneLogin();
    }
    const uid = creatorProfile?.id || item.creator?.id;
    if (!uid) return;
    try {
      const res = await api.getOrCreateDM(uid);
      setCreatorProfileOpen(false);
      nav.navigate("Chat", { roomId: res.data?.id, peer: creatorProfile || item.creator });
    } catch {
      Alert.alert("Message", "Unable to start chat right now.");
    }
  };

  const openShareSheet = async () => {
    setShareOpen(true);
    setSelectedFriends([]);
    try {
      const res = await api.searchMessageUsers("");
      setShareFriends(res.data || []);
    } catch {}
  };

  const sendReelToFriends = async () => {
    if (!isAuthed) {
      setShareOpen(false);
      return openPhoneLogin();
    }
    if (selectedFriends.length === 0) return;
    setSendingReel(true);
    try {
      const thumb =
        item.thumbnail ||
        item.thumbnail_url ||
        (playbackUri.includes("res.cloudinary.com") && playbackUri.includes("/video/upload/")
          ? playbackUri.replace("/video/upload/", "/video/upload/so_0,w_420,h_720,c_fill/").replace(/\.(mp4|mov|webm|mkv)$/i, ".jpg")
          : "");
      const payload = {
        video_id: item.id,
        playback_url: playbackUri,
        thumbnail: thumb,
        creator_username: item.creator?.username || "tixo",
        creator_avatar: item.creator?.avatar || item.creator?.avatar_url || "",
        caption: item.caption || "",
      };
      for (const uid of selectedFriends) {
        const dmRes = await api.getOrCreateDM(uid);
        await api.sendMessage(
          dmRes.data.id,
          `Reel by @${payload.creator_username}`,
          "reel",
          payload
        );
      }
      setShareOpen(false);
      setSelectedFriends([]);
      Alert.alert("Sent!", `Reel sent to ${selectedFriends.length} friend(s) in Messages.`);
    } catch {
      Alert.alert("Error", "Could not send reel.");
    } finally {
      setSendingReel(false);
    }
  };
  const [sharesCount, setSharesCount] = useState(item.shares_count || 0);

  const hostBase = API_BASE_URL.replace("/api/v1", "");
  const isOwnReel = !!currentUserId && currentUserId === item.creator?.id;
  const musicAudioUri = item.music?.audio_stream_url || item.music?.audio_url || "";
  const handleUseAudio = () => {
    if (!item.music) return;
    if (!isAuthed) return openPhoneLogin();
    nav.navigate("Upload", { preselectedMusic: item.music });
  };
  const rawVideoUri = item.playback_url?.startsWith("http")
    ? item.playback_url
    : `${hostBase}${item.playback_url || ""}`;
  const videoUri = rawVideoUri.includes("res.cloudinary.com") && rawVideoUri.includes("/video/upload/") && !rawVideoUri.includes("q_auto")
    ? rawVideoUri.replace("/video/upload/", "/video/upload/q_auto,vc_auto/")
    : rawVideoUri;
  const posterUri = item.thumbnail
    ? (item.thumbnail.startsWith("http") ? item.thumbnail : `${hostBase}${item.thumbnail}`)
    : (rawVideoUri.includes("res.cloudinary.com") ? rawVideoUri.replace(/\.(mp4|mov|webm|mkv)(\?.*)?$/i, ".jpg") : "");
  const avatarUri = item.creator?.avatar?.startsWith("http")
    ? item.creator.avatar
    : item.creator?.avatar
      ? `${hostBase}${item.creator.avatar}`
      : "";

  const handleLike = async () => {
    if (!isAuthed) return openPhoneLogin();
    const res = await api.toggleLike(item.id);
    setLiked(res.data.liked);
    setLikesCount((c: number) => (res.data.liked ? c + 1 : Math.max(0, c - 1)));
  };

  const handleRepost = async () => {
    if (!isAuthed) return openPhoneLogin();
    const res = await api.toggleRepost(item.id);
    setReposted(res.data.reposted);
    setRepostsCount((c: number) => (res.data.reposted ? c + 1 : Math.max(0, c - 1)));
  };

  const handleSave = async () => {
    if (!isAuthed) return openPhoneLogin();
    const res = await api.toggleSave(item.id);
    setSaved(res.data.saved);
    setMoreOpen(false);
  };

  const handleFollow = async () => {
    if (!isAuthed) return openPhoneLogin();
    const res = await api.toggleFollow(item.creator.id);
    setFollowing(res.data.following);
  };

  const handleGift = async () => {
    if (!isAuthed) return openPhoneLogin();
    const coins = parseInt(giftCoins, 10);
    if (!coins || coins < 1) return Alert.alert("Invalid", "Enter at least 1 Coin (₹1.00)");
    try {
      await api.giftCoins({ receiver_id: item.creator.id, coins, video_id: item.id, message: "Loved your reel!" });
      setGiftOpen(false);
      Alert.alert("Gift Sent!", `Sent ${coins} Coins (₹${coins}.00) to @${item.creator.username}`);
    } catch (e: any) {
      Alert.alert("Gift Failed", e.response?.data?.detail || "Insufficient coins");
    }
  };

  const openComments = async () => {
    setCommentsOpen(true);
    try {
      const res = await api.getComments(item.id);
      setComments(res.data.results || res.data || []);
    } catch {}
  };

  const postComment = async () => {
    if (!isAuthed) {
      setCommentsOpen(false);
      return openPhoneLogin();
    }
    if (!newComment.trim()) return;
    try {
      const res = await api.addComment(item.id, newComment.trim(), replyTarget?.id);
      if (replyTarget) {
        setComments((prev) =>
          prev.map((c) =>
            c.id === replyTarget.id ? { ...c, replies: [...(c.replies || []), res.data] } : c
          )
        );
        setExpandedReplies((prev) => ({ ...prev, [replyTarget.id]: true }));
        setReplyTarget(null);
      } else {
        setComments((prev) => [res.data, ...prev]);
      }
      setNewComment("");
    } catch (e: any) {
      Alert.alert("Blocked", e.response?.data?.detail || "Could not post comment");
    }
  };

  const getWatermarkedUrl = () => {
    const uname = (item.creator?.username || "tixo").replace(/\//g, "");
    if (videoUri && videoUri.includes("res.cloudinary.com") && videoUri.includes("/video/upload/")) {
      const label = encodeURIComponent(`TIXO @${uname}`);
      const transform = `fl_attachment:tixo_${uname}/l_text:Arial_30_bold:${label},co_white,b_rgb:00000090/fl_layer_apply,g_south_east,x_24,y_36`;
      return videoUri.replace("/video/upload/", `/video/upload/${transform}/`);
    }
    return videoUri;
  };

  const handleShareAnywhere = async () => {
    try {
      const res = await api.shareVideo(item.id);
      setSharesCount((c: number) => c + 1);
      const url = res.data?.watermark_url || getWatermarkedUrl();
      setShareOpen(false);
      await Share.share({
        message: `Watch @${item.creator?.username || "creator"} on Tixo!\n${url}`,
        url,
      });
    } catch {
      const url = getWatermarkedUrl();
      setShareOpen(false);
      await Share.share({
        message: `Watch @${item.creator?.username || "creator"} on Tixo!\n${url}`,
      });
    }
  };

  const handleDownloadWatermarked = async () => {
    try {
      const res = await api.shareVideo(item.id);
      setSharesCount((c: number) => c + 1);
      const url = res.data?.watermark_url || getWatermarkedUrl();
      setShareOpen(false);
      setMoreOpen(false);
      if (url) {
        await Linking.openURL(url);
      } else {
        Alert.alert("Unavailable", "Video download link not available.");
      }
    } catch {
      const url = getWatermarkedUrl();
      setShareOpen(false);
      setMoreOpen(false);
      if (url) Linking.openURL(url);
    }
  };

  const handleReport = async () => {
    if (!isAuthed) return openPhoneLogin();
    try {
      await api.reportContent({ target_type: "video", target_id: item.id, reason: "Inappropriate content" });
      setMoreOpen(false);
      Alert.alert("Reported", "Thank you. Our safety team will review this reel.");
    } catch {}
  };

  const filterOverlay = FILTER_TINTS[item.filter_name || "normal"] || "transparent";

  return (
    <View style={styles.container}>
      {videoUri ? (
        <Video
          source={{ uri: videoUri }}
          style={styles.video}
          resizeMode="cover"
          poster={posterUri || undefined}
          posterResizeMode="cover"
          repeat
          paused={!shouldPlay}
          muted={!!item.mute_original_audio}
          mixWithOthers="mix"
          automaticallyWaitsToMinimizeStalling
          bufferConfig={{
            minBufferMs: 1500,
            maxBufferMs: 5000,
            bufferForPlaybackMs: 500,
            bufferForPlaybackAfterRebufferMs: 1000,
          }}
        />
      ) : null}
      {musicAudioUri ? (
        <Video
          source={{ uri: musicAudioUri }}
          style={{ width: 0, height: 0 }}
          repeat
          paused={!shouldPlay}
          mixWithOthers="mix"
          ignoreSilentSwitch="ignore"
        />
      ) : null}
      {filterOverlay !== "transparent" && (
        <View pointerEvents="none" style={[StyleSheet.absoluteFillObject, { backgroundColor: filterOverlay }]} />
      )}

      {/* Bottom Left Creator + Caption + Song Pill */}
      <View style={styles.overlayBottom}>
        <View style={styles.creatorRow}>
          <TouchableOpacity
            onPress={openCreatorProfile}
            activeOpacity={0.8}
            style={{ flexDirection: "row", alignItems: "center", flexShrink: 1 }}
          >
            <View style={styles.avatarGradientRing}>
              {avatarUri ? (
                <Image source={{ uri: avatarUri }} style={styles.smallAvatar} />
              ) : (
                <View style={[styles.smallAvatar, styles.avatarFallback]}>
                  <Text style={styles.avatarInitial}>
                    {(item.creator?.username?.[0] || "T").toUpperCase()}
                  </Text>
                </View>
              )}
            </View>
            <Text style={styles.username} numberOfLines={1}>
              {item.creator?.username || "creator"}
            </Text>
            <BlueTickBadge visible={item.creator?.is_verified_blue_tick} tier={item.creator?.verification_tier} />
          </TouchableOpacity>
          {!isOwnReel ? (
            <TouchableOpacity
              onPress={handleFollow}
              style={[styles.followBtn, following && styles.followingBtn]}
            >
              <Text style={styles.followText}>{following ? "Following" : "Follow"}</Text>
            </TouchableOpacity>
          ) : null}
        </View>

        {!!item.caption && (
          <TouchableOpacity activeOpacity={0.85} onPress={() => setCaptionExpanded((v) => !v)}>
            <Text style={styles.caption} numberOfLines={captionExpanded ? 6 : 2}>
              {item.caption}
              {!captionExpanded && item.caption.length > 55 ? " ... more" : ""}
            </Text>
          </TouchableOpacity>
        )}

        {item.music && (
          <TouchableOpacity onPress={handleUseAudio} activeOpacity={0.8} style={styles.musicPill}>
            <TixoIcon name="music" size={13} color="#fff" />
            <Text style={styles.musicText} numberOfLines={1}>
              {item.music.title} • {item.music.artist}
            </Text>
          </TouchableOpacity>
        )}
      </View>

      {/* Right Action Rail (Instagram Reels style) */}
      <View style={styles.rightRail}>
        <View style={styles.railAvatarWrap}>
          <TouchableOpacity onPress={openCreatorProfile} activeOpacity={0.8}>
            {avatarUri ? (
              <Image source={{ uri: avatarUri }} style={styles.railAvatar} />
            ) : (
              <View style={[styles.railAvatar, styles.avatarFallback]}>
                <Text style={{ color: "#fff", fontWeight: "800", fontSize: 16 }}>
                  {(item.creator?.username?.[0] || "T").toUpperCase()}
                </Text>
              </View>
            )}
          </TouchableOpacity>
          {!isOwnReel && !following && (
            <TouchableOpacity onPress={handleFollow} style={styles.railPlusBadge}>
              <TixoIcon name="plus" size={11} color="#000" strokeWidth={3} />
            </TouchableOpacity>
          )}
        </View>

        <TouchableOpacity onPress={handleLike} style={styles.actionBtn}>
          <TixoIcon name={liked ? "heart-filled" : "heart"} size={28} color={liked ? "#EF4444" : "#FFFFFF"} />
          <Text style={styles.count}>{likesCount}</Text>
        </TouchableOpacity>

        <TouchableOpacity onPress={openComments} style={styles.actionBtn}>
          <TixoIcon name="comment" size={26} color="#FFFFFF" />
          <Text style={styles.count}>{item.comments_count || 0}</Text>
        </TouchableOpacity>

        <TouchableOpacity onPress={handleRepost} style={styles.actionBtn}>
          <TixoIcon name="repost" size={26} color={reposted ? "#10B981" : "#FFFFFF"} />
          <Text style={styles.count}>{repostsCount}</Text>
        </TouchableOpacity>

        <TouchableOpacity onPress={openShareSheet} style={styles.actionBtn}>
          <TixoIcon name="share" size={25} color="#FFFFFF" />
          <Text style={styles.count}>{sharesCount}</Text>
        </TouchableOpacity>

        <TouchableOpacity onPress={() => (isAuthed ? setGiftOpen(true) : openPhoneLogin())} style={styles.actionBtn}>
          <Text style={{ fontSize: 24 }}>🪙</Text>
          <Text style={styles.count}>Gift</Text>
        </TouchableOpacity>

        <TouchableOpacity onPress={() => setMoreOpen(true)} style={styles.actionBtn}>
          <TixoIcon name="more" size={24} color="#FFFFFF" />
        </TouchableOpacity>

        <TouchableOpacity onPress={handleUseAudio} activeOpacity={0.8} style={styles.musicDisc}>
          <TixoIcon name="music" size={16} color="#FFFFFF" />
        </TouchableOpacity>
      </View>

      {/* Share & Watermark Download Modal */}
      <Modal visible={shareOpen} transparent animationType="slide" onRequestClose={() => setShareOpen(false)}>
        <View style={styles.modalBackdrop}>
          <TouchableOpacity style={{ flex: 1 }} activeOpacity={1} onPress={() => setShareOpen(false)} />
          <View style={[styles.modalCard, { backgroundColor: "#18181B", maxHeight: "76%", paddingHorizontal: 14, paddingTop: 10 }]}>
            <View style={{ width: 38, height: 4, borderRadius: 2, backgroundColor: "#52525B", alignSelf: "center", marginBottom: 10 }} />
            <View style={{ flexDirection: "row", alignItems: "center", backgroundColor: "#27272A", borderRadius: 12, paddingHorizontal: 12, marginBottom: 14 }}>
              <TixoIcon name="search" size={16} color="#A1A1AA" />
              <TextInput
                value={shareSearch}
                onChangeText={setShareSearch}
                placeholder="Search friends to send reel..."
                placeholderTextColor="#A1A1AA"
                style={{ flex: 1, color: "#fff", paddingVertical: 8, marginLeft: 8 }}
              />
            </View>

            <ScrollView style={{ maxHeight: 240 }} showsVerticalScrollIndicator={false}>
              <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "flex-start" }}>
                {shareFriends
                  .filter((f) => !shareSearch.trim() || (f.username || "").toLowerCase().includes(shareSearch.trim().toLowerCase()))
                  .slice(0, 12)
                  .map((f) => {
                    const picked = selectedFriends.includes(f.id);
                    const av = f.avatar || f.avatar_url;
                    return (
                      <TouchableOpacity
                        key={f.id}
                        onPress={() =>
                          setSelectedFriends((prev) =>
                            picked ? prev.filter((id) => id !== f.id) : [...prev, f.id]
                          )
                        }
                        style={{ width: "33.3%", alignItems: "center", marginBottom: 14 }}
                      >
                        <View style={{ width: 60, height: 60, borderRadius: 30, borderWidth: picked ? 3 : 0, borderColor: "#EC4899", padding: picked ? 2 : 0, position: "relative" }}>
                          {av ? (
                            <Image source={{ uri: av }} style={{ width: "100%", height: "100%", borderRadius: 28 }} />
                          ) : (
                            <View style={{ width: "100%", height: "100%", borderRadius: 28, backgroundColor: "#334155", alignItems: "center", justifyContent: "center" }}>
                              <Text style={{ color: "#fff", fontWeight: "800", fontSize: 20 }}>{(f.username || "T")[0].toUpperCase()}</Text>
                            </View>
                          )}
                          {picked && (
                            <View style={{ position: "absolute", bottom: -2, right: -2, width: 20, height: 20, borderRadius: 10, backgroundColor: "#EC4899", alignItems: "center", justifyContent: "center" }}>
                              <TixoIcon name="check" size={12} color="#fff" />
                            </View>
                          )}
                        </View>
                        <Text numberOfLines={1} style={{ color: "#E4E4E7", fontSize: 11.5, fontWeight: "600", marginTop: 5, maxWidth: 86 }}>
                          {f.full_name || `@${f.username}`}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
              </View>
              {shareFriends.length === 0 && (
                <Text style={{ color: "#94A3B8", textAlign: "center", marginVertical: 20 }}>Login to send reels to friends.</Text>
              )}
            </ScrollView>

            {selectedFriends.length > 0 && (
              <TouchableOpacity
                onPress={sendReelToFriends}
                disabled={sendingReel}
                style={{ backgroundColor: "#EC4899", paddingVertical: 12, borderRadius: 12, alignItems: "center", marginBottom: 12 }}
              >
                <Text style={{ color: "#fff", fontWeight: "800", fontSize: 14 }}>
                  {sendingReel ? "Sending..." : `Send to ${selectedFriends.length} Friend${selectedFriends.length > 1 ? "s" : ""}`}
                </Text>
              </TouchableOpacity>
            )}

            <View style={{ flexDirection: "row", justifyContent: "space-around", borderTopWidth: 0.5, borderTopColor: "#27272A", paddingTop: 12 }}>
              <TouchableOpacity onPress={handleShareAnywhere} style={{ alignItems: "center" }}>
                <View style={{ width: 46, height: 46, borderRadius: 23, backgroundColor: "#22C55E", alignItems: "center", justifyContent: "center" }}>
                  <TixoIcon name="send" size={20} color="#fff" />
                </View>
                <Text style={{ color: "#E4E4E7", fontSize: 11, marginTop: 5 }}>WhatsApp</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={handleDownloadWatermarked} style={{ alignItems: "center" }}>
                <View style={{ width: 46, height: 46, borderRadius: 23, backgroundColor: "#3B82F6", alignItems: "center", justifyContent: "center" }}>
                  <TixoIcon name="download" size={20} color="#fff" />
                </View>
                <Text style={{ color: "#E4E4E7", fontSize: 11, marginTop: 5 }}>Download</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={handleShareAnywhere} style={{ alignItems: "center" }}>
                <View style={{ width: 46, height: 46, borderRadius: 23, backgroundColor: "#27272A", alignItems: "center", justifyContent: "center" }}>
                  <TixoIcon name="share" size={20} color="#fff" />
                </View>
                <Text style={{ color: "#E4E4E7", fontSize: 11, marginTop: 5 }}>Share</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* More Options Modal */}
      <Modal visible={moreOpen} transparent animationType="fade">
        <TouchableOpacity style={styles.modalBackdrop} activeOpacity={1} onPress={() => setMoreOpen(false)}>
          <View style={styles.modalCard}>
            <TouchableOpacity onPress={handleSave} style={styles.moreRow}>
              <TixoIcon name={saved ? "bookmark-filled" : "bookmark"} size={20} color="#fff" />
              <Text style={styles.moreText}>{saved ? "Remove from Saved" : "Save Reel"}</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={handleDownloadWatermarked} style={styles.moreRow}>
              <TixoIcon name="download" size={20} color="#fff" />
              <Text style={styles.moreText}>Download (with Tixo Watermark)</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={handleReport} style={styles.moreRow}>
              <TixoIcon name="shield" size={20} color="#EF4444" />
              <Text style={[styles.moreText, { color: "#EF4444" }]}>Report Reel</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={() => setMoreOpen(false)} style={{ marginTop: 8, alignSelf: "center" }}>
              <Text style={{ color: "#94a3b8", fontWeight: "700" }}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </TouchableOpacity>
      </Modal>

      {/* Send Coin Gift Modal */}
      <Modal visible={giftOpen} transparent animationType="slide">
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Send 🪙 Coins to @{item.creator?.username}</Text>
            <Text style={styles.rateNote}>Rate: 1 Coin = ₹1.00 INR</Text>
            <TextInput
              keyboardType="numeric"
              value={giftCoins}
              onChangeText={setGiftCoins}
              style={styles.input}
              placeholder="Coins (e.g. 10, 50, 100)"
              placeholderTextColor="#94a3b8"
            />
            <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
              <TouchableOpacity onPress={() => setGiftOpen(false)} style={[styles.mBtn, { backgroundColor: "#475569" }]}>
                <Text style={styles.mBtnText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={handleGift} style={[styles.mBtn, { backgroundColor: "#EC4899" }]}>
                <Text style={styles.mBtnText}>Send ₹{giftCoins || 0}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Comments Modal */}
      <Modal visible={commentsOpen} transparent animationType="slide" onRequestClose={() => setCommentsOpen(false)}>
        <View style={styles.modalBackdrop}>
          <TouchableOpacity style={{ flex: 1 }} activeOpacity={1} onPress={() => setCommentsOpen(false)} />
          <View style={[styles.modalCard, { maxHeight: "78%", backgroundColor: "#18181B", paddingHorizontal: 14, paddingTop: 10 }]}>
            <View style={{ width: 38, height: 4, borderRadius: 2, backgroundColor: "#52525B", alignSelf: "center", marginBottom: 10 }} />
            <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
              <Text style={[styles.modalTitle, { marginBottom: 0 }]}>Comments ({comments.length})</Text>
              <TouchableOpacity onPress={() => setCommentsOpen(false)}>
                <TixoIcon name="close" size={20} color="#A1A1AA" />
              </TouchableOpacity>
            </View>

            <ScrollView style={{ maxHeight: 330 }} showsVerticalScrollIndicator={false}>
              {comments.map((c) => {
                const avatar = c.user?.avatar || c.user?.avatar_url;
                const replies = c.replies || [];
                const showReplies = !!expandedReplies[c.id];
                return (
                  <View key={c.id} style={{ marginBottom: 14 }}>
                    <View style={{ flexDirection: "row", alignItems: "flex-start" }}>
                      {avatar ? (
                        <Image source={{ uri: avatar }} style={{ width: 34, height: 34, borderRadius: 17, marginRight: 10 }} />
                      ) : (
                        <View style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: "#EC4899", alignItems: "center", justifyContent: "center", marginRight: 10 }}>
                          <Text style={{ color: "#fff", fontWeight: "800" }}>{(c.user?.username || "T")[0].toUpperCase()}</Text>
                        </View>
                      )}
                      <View style={{ flex: 1 }}>
                        <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                          <Text style={{ color: "#fff", fontWeight: "700", fontSize: 13 }}>@{c.user?.username}</Text>
                          <BlueTickBadge visible={c.user?.is_verified_blue_tick} tier={c.user?.verification_tier} size={12} />
                          <Text style={{ color: "#71717A", fontSize: 11, marginLeft: 4 }}>{formatAgo(c.created_at)}</Text>
                          {c.creator_liked && (
                            <View style={{ flexDirection: "row", alignItems: "center", marginLeft: 4, backgroundColor: "rgba(239,68,68,0.18)", paddingHorizontal: 5, paddingVertical: 1, borderRadius: 8 }}>
                              <TixoIcon name="heart-filled" size={10} color="#EF4444" />
                            </View>
                          )}
                        </View>
                        <Text style={{ color: "#F4F4F5", fontSize: 13.5, marginTop: 2 }}>{c.text}</Text>
                        <TouchableOpacity onPress={() => setReplyTarget({ id: c.id, username: c.user?.username })} style={{ marginTop: 4 }}>
                          <Text style={{ color: "#A1A1AA", fontSize: 11.5, fontWeight: "700" }}>Reply</Text>
                        </TouchableOpacity>
                      </View>
                      <TouchableOpacity onPress={() => handleCommentLike(c.id)} style={{ alignItems: "center", paddingLeft: 10 }}>
                        <TixoIcon name={c.is_liked ? "heart-filled" : "heart"} size={16} color={c.is_liked ? "#EF4444" : "#A1A1AA"} />
                        <Text style={{ color: "#A1A1AA", fontSize: 11, marginTop: 2 }}>{c.likes_count || 0}</Text>
                      </TouchableOpacity>
                    </View>

                    {replies.length > 0 && (
                      <View style={{ marginLeft: 44, marginTop: 6 }}>
                        <TouchableOpacity onPress={() => setExpandedReplies((p) => ({ ...p, [c.id]: !p[c.id] }))}>
                          <Text style={{ color: "#A1A1AA", fontSize: 11.5, fontWeight: "700" }}>
                            {showReplies ? "Hide replies" : `View ${replies.length} more ${replies.length === 1 ? "reply" : "replies"}`}
                          </Text>
                        </TouchableOpacity>
                        {showReplies &&
                          replies.map((r: any) => {
                            const rAv = r.user?.avatar || r.user?.avatar_url;
                            return (
                              <View key={r.id} style={{ flexDirection: "row", alignItems: "flex-start", marginTop: 10 }}>
                                {rAv ? (
                                  <Image source={{ uri: rAv }} style={{ width: 26, height: 26, borderRadius: 13, marginRight: 8 }} />
                                ) : (
                                  <View style={{ width: 26, height: 26, borderRadius: 13, backgroundColor: "#3B82F6", alignItems: "center", justifyContent: "center", marginRight: 8 }}>
                                    <Text style={{ color: "#fff", fontWeight: "800", fontSize: 11 }}>{(r.user?.username || "T")[0].toUpperCase()}</Text>
                                  </View>
                                )}
                                <View style={{ flex: 1 }}>
                                  <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                                    <Text style={{ color: "#fff", fontWeight: "700", fontSize: 12 }}>@{r.user?.username}</Text>
                                    <Text style={{ color: "#71717A", fontSize: 10 }}>{formatAgo(r.created_at)}</Text>
                                  </View>
                                  <Text style={{ color: "#E4E4E7", fontSize: 13, marginTop: 1 }}>{r.text}</Text>
                                </View>
                                <TouchableOpacity onPress={() => handleCommentLike(r.id)} style={{ alignItems: "center", paddingLeft: 8 }}>
                                  <TixoIcon name={r.is_liked ? "heart-filled" : "heart"} size={14} color={r.is_liked ? "#EF4444" : "#A1A1AA"} />
                                  <Text style={{ color: "#A1A1AA", fontSize: 10 }}>{r.likes_count || 0}</Text>
                                </TouchableOpacity>
                              </View>
                            );
                          })}
                      </View>
                    )}
                  </View>
                );
              })}
              {comments.length === 0 && <Text style={{ color: "#71717A", marginVertical: 20, textAlign: "center" }}>No comments yet. Be the first!</Text>}
            </ScrollView>

            <View style={{ flexDirection: "row", justifyContent: "space-between", paddingVertical: 8, borderTopWidth: 0.5, borderTopColor: "#27272A" }}>
              {["❤️", "🙌", "🔥", "👏", "😢", "😍", "😮", "😂"].map((emo) => (
                <TouchableOpacity key={emo} onPress={() => setNewComment((prev) => `${prev}${emo}`)} style={{ paddingHorizontal: 4 }}>
                  <Text style={{ fontSize: 20 }}>{emo}</Text>
                </TouchableOpacity>
              ))}
            </View>

            {replyTarget && (
              <View style={{ flexDirection: "row", justifyContent: "space-between", backgroundColor: "#27272A", paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8, marginBottom: 6 }}>
                <Text style={{ color: "#A1A1AA", fontSize: 11.5 }}>Replying to @{replyTarget.username}</Text>
                <TouchableOpacity onPress={() => setReplyTarget(null)}>
                  <Text style={{ color: "#EC4899", fontSize: 11.5, fontWeight: "700" }}>Cancel</Text>
                </TouchableOpacity>
              </View>
            )}

            <View style={{ flexDirection: "row", alignItems: "center", marginTop: 4 }}>
              <TextInput
                value={newComment}
                onChangeText={setNewComment}
                placeholder={isAuthed ? "Join the conversation..." : "Tap Post to login with phone..."}
                placeholderTextColor="#94a3b8"
                style={[styles.input, { flex: 1, marginBottom: 0, marginRight: 8, borderRadius: 20 }]}
              />
              <TouchableOpacity onPress={postComment} style={[styles.mBtn, { backgroundColor: "#EC4899", borderRadius: 20 }]}>
                <TixoIcon name="send" size={18} color="#fff" />
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
      {/* Creator Public Profile Modal */}
      <Modal
        visible={creatorProfileOpen}
        animationType="slide"
        onRequestClose={() => setCreatorProfileOpen(false)}
      >
        <View style={{ flex: 1, backgroundColor: "#09090B" }}>
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingTop: 44, paddingHorizontal: 16, paddingBottom: 12, borderBottomWidth: 1, borderBottomColor: "rgba(255,255,255,0.08)" }}>
            <View style={{ flexDirection: "row", alignItems: "center" }}>
              <Text style={{ color: "#fff", fontSize: 17, fontWeight: "800" }}>
                @{creatorProfile?.username || item.creator?.username}
              </Text>
              <BlueTickBadge
                visible={creatorProfile?.is_verified_blue_tick ?? item.creator?.is_verified_blue_tick}
                tier={creatorProfile?.verification_tier ?? item.creator?.verification_tier}
              />
            </View>
            <TouchableOpacity onPress={() => setCreatorProfileOpen(false)} style={{ padding: 6 }}>
              <TixoIcon name="close" size={22} color="#fff" />
            </TouchableOpacity>
          </View>

          <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }}>
            <View style={{ alignItems: "center", marginBottom: 16 }}>
              {(creatorProfile?.avatar_url || creatorProfile?.avatar || avatarUri) ? (
                <Image
                  source={{ uri: creatorProfile?.avatar_url || creatorProfile?.avatar || avatarUri }}
                  style={{ width: 92, height: 92, borderRadius: 46, borderWidth: 2, borderColor: "#EC4899" }}
                />
              ) : (
                <View style={{ width: 92, height: 92, borderRadius: 46, backgroundColor: "#1E1B4B", alignItems: "center", justifyContent: "center", borderWidth: 2, borderColor: "#EC4899" }}>
                  <Text style={{ color: "#fff", fontSize: 34, fontWeight: "800" }}>
                    {((creatorProfile?.username || item.creator?.username || "T")[0]).toUpperCase()}
                  </Text>
                </View>
              )}
              <Text style={{ color: "#fff", fontSize: 18, fontWeight: "800", marginTop: 10 }}>
                {creatorProfile?.full_name || creatorProfile?.username || item.creator?.username}
              </Text>
              {!!creatorProfile?.bio && (
                <Text style={{ color: "#CBD5E1", fontSize: 13, textAlign: "center", marginTop: 6 }}>
                  {creatorProfile.bio}
                </Text>
              )}

              <View style={{ flexDirection: "row", justifyContent: "space-around", width: "100%", marginTop: 18 }}>
                <View style={{ alignItems: "center" }}>
                  <Text style={{ color: "#fff", fontSize: 18, fontWeight: "800" }}>{creatorReels.length}</Text>
                  <Text style={{ color: "#94A3B8", fontSize: 12 }}>Reels</Text>
                </View>
                <View style={{ alignItems: "center" }}>
                  <Text style={{ color: "#fff", fontSize: 18, fontWeight: "800" }}>{creatorProfile?.followers_count ?? 0}</Text>
                  <Text style={{ color: "#94A3B8", fontSize: 12 }}>Followers</Text>
                </View>
                <View style={{ alignItems: "center" }}>
                  <Text style={{ color: "#fff", fontSize: 18, fontWeight: "800" }}>{creatorProfile?.following_count ?? 0}</Text>
                  <Text style={{ color: "#94A3B8", fontSize: 12 }}>Following</Text>
                </View>
              </View>

              <View style={{ flexDirection: "row", gap: 10, width: "100%", marginTop: 18 }}>
                <TouchableOpacity
                  onPress={handleFollow}
                  style={{ flex: 1, paddingVertical: 11, borderRadius: 12, backgroundColor: following ? "#1E293B" : "#EC4899", alignItems: "center" }}
                >
                  <Text style={{ color: "#fff", fontWeight: "800", fontSize: 14 }}>
                    {following ? "Following" : "Follow"}
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={messageCreator}
                  style={{ flex: 1, paddingVertical: 11, borderRadius: 12, backgroundColor: "#1E293B", borderWidth: 1, borderColor: "rgba(255,255,255,0.16)", alignItems: "center" }}
                >
                  <Text style={{ color: "#fff", fontWeight: "800", fontSize: 14 }}>Message</Text>
                </TouchableOpacity>
              </View>
            </View>

            <Text style={{ color: "#94A3B8", fontSize: 12, fontWeight: "700", marginBottom: 10, textTransform: "uppercase", letterSpacing: 0.6 }}>
              Reels
            </Text>
            {creatorLoading ? (
              <Text style={{ color: "#94A3B8", textAlign: "center", paddingVertical: 24 }}>Loading profile...</Text>
            ) : creatorReels.length === 0 ? (
              <Text style={{ color: "#64748B", textAlign: "center", paddingVertical: 24 }}>No reels uploaded yet.</Text>
            ) : (
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 4 }}>
                {creatorReels.map((r: any) => {
                  const rawUrl = r.video_url || r.file || "";
                  const fullVideo = rawUrl.startsWith("http") ? rawUrl : rawUrl ? `${API_BASE_URL.replace(/\/api\/v1\/?$/, "")}${rawUrl}` : "";
                  const thumb =
                    r.thumbnail_url ||
                    r.thumbnail ||
                    (fullVideo.includes("res.cloudinary.com") && fullVideo.includes("/video/upload/")
                      ? fullVideo.replace("/video/upload/", "/video/upload/so_0,w_360,h_540,c_fill/").replace(/\.(mp4|mov|webm|mkv)$/i, ".jpg")
                      : "");
                  const cellW = Math.floor((width - 40) / 3);
                  return (
                    <TouchableOpacity
                      key={String(r.id)}
                      onPress={() => fullVideo && setPreviewReelUri(fullVideo)}
                      style={{ width: cellW, height: cellW * 1.45, borderRadius: 8, overflow: "hidden", backgroundColor: "#18181B" }}
                    >
                      {thumb ? (
                        <Image source={{ uri: thumb }} style={{ width: "100%", height: "100%" }} resizeMode="cover" />
                      ) : (
                        <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
                          <TixoIcon name="play" size={20} color="#fff" />
                        </View>
                      )}
                      <View style={{ position: "absolute", bottom: 4, left: 6, flexDirection: "row", alignItems: "center", gap: 3 }}>
                        <TixoIcon name="play" size={10} color="#fff" />
                        <Text style={{ color: "#fff", fontSize: 10, fontWeight: "700" }}>{r.views_count || 0}</Text>
                      </View>
                    </TouchableOpacity>
                  );
                })}
              </View>
            )}
          </ScrollView>
        </View>
      </Modal>

      <Modal visible={!!previewReelUri} transparent animationType="fade" onRequestClose={() => setPreviewReelUri(null)}>
        <View style={{ flex: 1, backgroundColor: "#000", justifyContent: "center" }}>
          {previewReelUri ? (
            <Video source={{ uri: previewReelUri }} style={{ width: "100%", height: "100%" }} resizeMode="contain" repeat controls />
          ) : null}
          <TouchableOpacity onPress={() => setPreviewReelUri(null)} style={{ position: "absolute", top: 44, right: 16, backgroundColor: "rgba(0,0,0,0.6)", padding: 10, borderRadius: 20 }}>
            <TixoIcon name="close" size={22} color="#fff" />
          </TouchableOpacity>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { width, height: height - 64, backgroundColor: "#000" },
  video: { ...StyleSheet.absoluteFillObject },
  overlayBottom: { position: "absolute", bottom: 24, left: 14, right: 82 },
  creatorRow: { flexDirection: "row", alignItems: "center", marginBottom: 8 },
  avatarGradientRing: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 2,
    borderColor: "#EC4899",
    padding: 2,
    marginRight: 8,
  },
  smallAvatar: { width: "100%", height: "100%", borderRadius: 16 },
  avatarFallback: { backgroundColor: "#27272A", alignItems: "center", justifyContent: "center" },
  avatarInitial: { color: "#fff", fontWeight: "800", fontSize: 13 },
  username: { color: "#fff", fontSize: 15, fontWeight: "700", maxWidth: 135 },
  followBtn: {
    marginLeft: 10,
    borderWidth: 1.2,
    borderColor: "#fff",
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 8,
  },
  followingBtn: { backgroundColor: "rgba(255,255,255,0.18)", borderColor: "rgba(255,255,255,0.4)" },
  followText: { color: "#fff", fontWeight: "700", fontSize: 12 },
  caption: { color: "#f8fafc", fontSize: 13.5, marginBottom: 8, lineHeight: 19 },
  musicPill: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "rgba(0,0,0,0.48)",
    alignSelf: "flex-start",
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 14,
    gap: 6,
    maxWidth: width * 0.65,
  },
  musicText: { color: "#f1f5f9", fontSize: 12, fontWeight: "600" },
  rightRail: { position: "absolute", right: 10, bottom: 26, alignItems: "center" },
  railAvatarWrap: { marginBottom: 18, alignItems: "center" },
  railAvatar: { width: 42, height: 42, borderRadius: 21, borderWidth: 1.5, borderColor: "#fff" },
  railPlusBadge: {
    position: "absolute",
    bottom: -7,
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: "#FACC15",
    alignItems: "center",
    justifyContent: "center",
  },
  actionBtn: { alignItems: "center", marginBottom: 14 },
  count: { color: "#fff", fontSize: 11.5, fontWeight: "700", marginTop: 3 },
  musicDisc: {
    width: 34,
    height: 34,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: "#fff",
    backgroundColor: "#18181B",
    alignItems: "center",
    justifyContent: "center",
    marginTop: 4,
  },
  modalBackdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.72)", justifyContent: "flex-end" },
  modalCard: { backgroundColor: "#18181B", padding: 20, borderTopLeftRadius: 20, borderTopRightRadius: 20 },
  modalTitle: { color: "#fff", fontSize: 17, fontWeight: "700", marginBottom: 6 },
  rateNote: { color: "#F59E0B", fontSize: 13, marginBottom: 12, fontWeight: "600" },
  input: { backgroundColor: "#27272A", color: "#fff", padding: 12, borderRadius: 10, marginBottom: 12 },
  mBtn: { paddingVertical: 10, paddingHorizontal: 18, borderRadius: 10 },
  mBtnText: { color: "#fff", fontWeight: "700" },
  moreRow: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: "#27272A" },
  moreText: { color: "#fff", fontSize: 15, fontWeight: "600" },
});
