import { useNavigation } from "@react-navigation/native";
import React, { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Image,
  Modal,
  RefreshControl,
  ScrollView,
  Share,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { launchImageLibrary } from "react-native-image-picker";
import { useAppTheme, useAuth } from "../../App";
import { BlueTickBadge } from "../components/BlueTickBadge";
import { VideoCard } from "../components/VideoCard";
import { TixoIcon } from "../components/TixoIcon";
import { api, API_BASE_URL, uploadFileToCloudinary } from "../services/api";

export const ProfileScreen: React.FC = () => {
  const { theme, toggleTheme } = useAppTheme();
  const { isAuthed, openPhoneLogin, logout } = useAuth();
  const nav = useNavigation<any>();

  const [me, setMe] = useState<any>(null);
  const [tab, setTab] = useState<"reels" | "liked" | "saved">("reels");
  const [videos, setVideos] = useState<any[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [selectedReel, setSelectedReel] = useState<any>(null);

  // Drawers & Modals
  const [menuOpen, setMenuOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [referOpen, setReferOpen] = useState(false);
  const [insightsOpen, setInsightsOpen] = useState(false);
  const [insightsData, setInsightsData] = useState<any>(null);
  const [supportOpen, setSupportOpen] = useState(false);
  const supportScrollRef = useRef<ScrollView>(null);
  const [supportQuery, setSupportQuery] = useState("");
  const [supportMsgs, setSupportMsgs] = useState<{ from: "ai" | "user"; text: string }[]>([
    { from: "ai", text: "Namaste! Main Tixo AI Support hoon. App ke kisi bhi feature ke baare me puchhein — Reels, Live, PK Battle, Coins, Razorpay, Ticks, Chat ya Insights!" },
  ]);
  const [supportSuggestions, setSupportSuggestions] = useState<string[]>([
    "5K Yellow aur 50K Blue Tick kaise milega?",
    "LIVE PK Battle aur Multi-Guest kaise chalayein?",
    "Coins kaise kharidein aur withdraw karein?",
  ]);
  const [privacyOpen, setPrivacyOpen] = useState(false);

  const openInsights = async () => {
    setMenuOpen(false);
    setInsightsOpen(true);
    try {
      const res = await api.getCreatorAnalytics();
      setInsightsData(res.data);
    } catch {}
  };

  const sendSupportQuestion = async (qText?: string) => {
    const q = (qText ?? supportQuery).trim();
    if (!q) return;
    setSupportMsgs((prev) => [...prev, { from: "user", text: q }]);
    if (!qText) setSupportQuery("");
    try {
      const res = await api.askSupportAI(q);
      setSupportMsgs((prev) => [...prev, { from: "ai", text: res.data.reply }]);
      setTimeout(() => supportScrollRef.current?.scrollToEnd({ animated: true }), 100);
      if (res.data.suggestions) setSupportSuggestions(res.data.suggestions);
    } catch {
      setSupportMsgs((prev) => [...prev, { from: "ai", text: "Network issue — kripya dubara try karein." }]);
    }
  };

  const updateChatPrivacy = async (val: string) => {
    try {
      const res = await api.updateMe({ allow_messages_from: val });
      setMe(res.data);
      setPrivacyOpen(false);
      Alert.alert("Saved", `Chat messages allowed from: ${val}`);
    } catch {}
  };
  const [followModalType, setFollowModalType] = useState<"followers" | "following" | null>(null);
  const [followList, setFollowList] = useState<any[]>([]);
  const [followLoading, setFollowLoading] = useState(false);

  // Edit Profile Form
  const [editName, setEditName] = useState("");
  const [editUsername, setEditUsername] = useState("");
  const [editBio, setEditBio] = useState("");
  const [editAvatarUrl, setEditAvatarUrl] = useState("");
  const [savingProfile, setSavingProfile] = useState(false);

  // Settings Toggles
  const [privateAccount, setPrivateAccount] = useState(false);
  const [pushNotifs, setPushNotifs] = useState(true);

  const hostBase = API_BASE_URL.replace("/api/v1", "");

  const loadProfile = async () => {
    if (!isAuthed) return;
    try {
      const res = await api.getMe();
      setMe(res.data);
      setEditName(res.data.full_name || "");
      setEditUsername(res.data.username || "");
      setEditBio(res.data.bio || "");
      setEditAvatarUrl(res.data.avatar_url || res.data.avatar || "");
      const vids = await api.getProfileReelsTab(res.data.username, tab);
      setVideos(vids.data.results || vids.data || []);
    } catch {}
  };

  useEffect(() => {
    loadProfile();
  }, [isAuthed, tab]);

  const onRefresh = async () => {
    setRefreshing(true);
    await loadProfile();
    setRefreshing(false);
  };

  const getThumbnailUrl = (item: any) => {
    const raw = item.thumbnail || item.thumbnail_url || "";
    if (raw) return raw.startsWith("http") ? raw : `${hostBase}${raw}`;
    const vid = item.playback_url || item.video_url || "";
    if (vid && vid.includes("res.cloudinary.com")) {
      return vid.replace(/\.(mp4|mov|webm|mkv)(\?.*)?$/i, ".jpg");
    }
    return "";
  };

  const handleDeleteReel = (videoId: string) => {
    Alert.alert("Delete Reel?", "Kya aap is video ko permanently delete karna chahte hain?", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: async () => {
          try {
            await api.deleteVideo(videoId);
            setSelectedReel(null);
            setVideos((prev) => prev.filter((v) => v.id !== videoId));
            Alert.alert("Deleted", "Video delete ho gaya hai.");
          } catch (e: any) {
            Alert.alert("Error", e?.response?.data?.detail || "Video delete nahi ho paya.");
          }
        },
      },
    ]);
  };

  const openFollowModal = async (type: "followers" | "following") => {
    if (!me?.id) return;
    setFollowModalType(type);
    setFollowLoading(true);
    try {
      const res = type === "followers" ? await api.getFollowers(me.id) : await api.getFollowing(me.id);
      setFollowList(res.data.results || res.data || []);
    } catch {
      setFollowList([]);
    }
    setFollowLoading(false);
  };

  const handleToggleFollowInList = async (userId: string) => {
    try {
      const res = await api.toggleFollow(userId);
      setFollowList((prev) =>
        prev.map((u) => (u.id === userId ? { ...u, is_following: res.data.following } : u))
      );
      loadProfile();
    } catch {}
  };

  const pickAvatarPhoto = async () => {
    try {
      const res = await launchImageLibrary({ mediaType: "photo", quality: 0.8 });
      const asset = res.assets?.[0];
      if (!asset?.uri) return;
      const cfg = await api.getUploadConfig();
      const cloudName = cfg.data?.cloudinary_cloud_name || "";
      const uploadPreset = cfg.data?.cloudinary_upload_preset || "";
      if (cloudName && uploadPreset) {
        const url = await uploadFileToCloudinary(
          asset.uri,
          asset.type || "image/jpeg",
          asset.fileName || "avatar.jpg",
          "image",
          cloudName,
          uploadPreset
        );
        setEditAvatarUrl(url);
      } else {
        Alert.alert("Cloudinary Needed", "Set CLOUDINARY_CLOUD_NAME & CLOUDINARY_UPLOAD_PRESET on Render to upload profile photos.");
      }
    } catch {
      Alert.alert("Photo Error", "Could not upload profile photo.");
    }
  };

  const saveEditProfile = async () => {
    setSavingProfile(true);
    try {
      const payload: any = {
        full_name: editName.trim(),
        username: editUsername.trim().toLowerCase(),
        bio: editBio.trim(),
      };
      if (editAvatarUrl && editAvatarUrl.startsWith("http")) {
        payload.avatar_url = editAvatarUrl;
      }
      const res = await api.updateMe(payload);
      setMe(res.data);
      setEditOpen(false);
      Alert.alert("Saved", "Profile updated successfully!");
    } catch (e: any) {
      Alert.alert("Error", e?.response?.data?.username?.[0] || e?.response?.data?.detail || "Could not update profile.");
    }
    setSavingProfile(false);
  };

  if (!isAuthed) {
    return (
      <View style={[styles.guestContainer, { backgroundColor: theme.bg }]}>
        <View style={styles.guestAvatar}>
          <TixoIcon name="profile" size={40} color="#EC4899" />
        </View>
        <Text style={[styles.guestTitle, { color: theme.text }]}>Sign in to Tixo</Text>
        <Text style={{ color: theme.subtext, textAlign: "center", marginBottom: 20 }}>
          Verify with your Phone Number to save Reels, send 🪙 Coins, and chat with creators.
        </Text>
        <TouchableOpacity onPress={openPhoneLogin} style={styles.loginBtn}>
          <Text style={{ color: "#fff", fontWeight: "800" }}>Login / Sign Up with Phone</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const avatarSrc = me?.avatar
    ? me.avatar.startsWith("http")
      ? me.avatar
      : `${hostBase}${me.avatar}`
    : "";

  return (
    <View style={[styles.container, { backgroundColor: theme.bg }]}>
      {/* Top Bar: + Create Reel on Left, Bell & 3-Line Menu on Right */}
      <View style={styles.topRow}>
        <TouchableOpacity onPress={() => nav.navigate("Upload")} style={styles.topIconBtn}>
          <TixoIcon name="plus" size={24} color={theme.text} />
        </TouchableOpacity>

        <Text style={[styles.topUsername, { color: theme.text }]} numberOfLines={1}>
          @{me?.username || "tixo"}
        </Text>

        <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
          <TouchableOpacity onPress={() => nav.navigate("NotificationsModal")}>
            <TixoIcon name="bell" size={22} color={theme.text} />
          </TouchableOpacity>
          <TouchableOpacity onPress={() => setMenuOpen(true)}>
            <TixoIcon name="menu" size={24} color={theme.text} />
          </TouchableOpacity>
        </View>
      </View>

      {/* Profile Header */}
      <View style={styles.header}>
        <View style={styles.avatarRing}>
          {avatarSrc ? (
            <Image source={{ uri: avatarSrc }} style={styles.avatarImg} />
          ) : (
            <View style={[styles.avatarImg, { backgroundColor: "#1E293B", alignItems: "center", justifyContent: "center" }]}>
              <Text style={{ color: "#fff", fontSize: 30, fontWeight: "800" }}>
                {(me?.username?.[0] || "T").toUpperCase()}
              </Text>
            </View>
          )}
        </View>
        <View style={{ flex: 1 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            <Text style={[styles.name, { color: theme.text }]}>{me?.full_name || me?.username}</Text>
            <BlueTickBadge visible={me?.is_verified_blue_tick} tier={me?.verification_tier} />
          </View>
          <Text style={{ color: theme.subtext, fontSize: 13 }}>@{me?.username}</Text>
          {!!me?.bio && <Text style={{ color: theme.text, marginTop: 4, fontSize: 13 }}>{me.bio}</Text>}
        </View>
      </View>

      {/* Stats Row: Reels | Followers (tappable) | Following (tappable) */}
      <View style={styles.statsRow}>
        <View style={styles.statBox}>
          <Text style={[styles.statNum, { color: theme.text }]}>{videos.length}</Text>
          <Text style={{ color: theme.subtext, fontSize: 12 }}>Reels</Text>
        </View>
        <TouchableOpacity onPress={() => openFollowModal("followers")} style={styles.statBox}>
          <Text style={[styles.statNum, { color: theme.text }]}>{me?.followers_count ?? 0}</Text>
          <Text style={{ color: theme.subtext, fontSize: 12 }}>Followers</Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={() => openFollowModal("following")} style={styles.statBox}>
          <Text style={[styles.statNum, { color: theme.text }]}>{me?.following_count ?? 0}</Text>
          <Text style={{ color: theme.subtext, fontSize: 12 }}>Following</Text>
        </TouchableOpacity>
      </View>

      {/* Front Action Buttons: Coin Wallet & Message (Edit Profile is inside 3-line menu) */}
      <View style={styles.actionsRow}>
        <TouchableOpacity onPress={() => nav.navigate("Wallet")} style={[styles.actionBtn, { backgroundColor: theme.primary }]}>
          <Text style={{ color: "#fff", fontWeight: "700" }}>🪙 Coin Wallet</Text>
        </TouchableOpacity>
        <TouchableOpacity
          onPress={() => nav.navigate("Messages")}
          style={[styles.actionBtn, { backgroundColor: theme.card, borderWidth: 1, borderColor: theme.border, flexDirection: "row", gap: 6 }]}
        >
          <TixoIcon name="message" size={16} color={theme.text} />
          <Text style={{ color: theme.text, fontWeight: "700" }}>Message</Text>
        </TouchableOpacity>
      </View>

      {/* Reels / Liked / Saved Tabs (Vector Icons) */}
      <View style={[styles.tabsRow, { borderColor: theme.border }]}>
        {(
          [
            { key: "reels", label: "Reels", icon: "reels" },
            { key: "liked", label: "Liked", icon: "heart" },
            { key: "saved", label: "Saved", icon: "bookmark" },
          ] as const
        ).map((t) => (
          <TouchableOpacity
            key={t.key}
            onPress={() => setTab(t.key)}
            style={[styles.tabBtn, tab === t.key && { borderBottomWidth: 2, borderBottomColor: theme.primary }]}
          >
            <TixoIcon name={t.icon} size={16} color={tab === t.key ? theme.primary : theme.subtext} />
            <Text style={{ color: tab === t.key ? theme.text : theme.subtext, fontWeight: "700", fontSize: 13 }}>
              {t.label}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      <FlatList
        data={videos}
        numColumns={3}
        keyExtractor={(v) => v.id}
        contentContainerStyle={{ padding: 2, paddingBottom: 24 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={theme.primary} />}
        renderItem={({ item }) => {
          const thumb = getThumbnailUrl(item);
          return (
            <TouchableOpacity
              activeOpacity={0.85}
              onPress={() => setSelectedReel(item)}
              style={[styles.gridItem, { backgroundColor: theme.card }]}
            >
              {thumb ? (
                <Image source={{ uri: thumb }} style={StyleSheet.absoluteFillObject} resizeMode="cover" />
              ) : (
                <View style={[StyleSheet.absoluteFillObject, { backgroundColor: "#18181B", alignItems: "center", justifyContent: "center" }]}>
                  <TixoIcon name="reels" size={26} color="#64748B" />
                </View>
              )}
              <View style={styles.gridOverlay}>
                <TixoIcon name="play" size={12} color="#fff" />
                <Text style={{ color: "#fff", fontSize: 11, fontWeight: "700" }}>{item.views_count || 0}</Text>
              </View>
            </TouchableOpacity>
          );
        }}
        ListEmptyComponent={
          <Text style={{ color: theme.subtext, textAlign: "center", marginTop: 40 }}>No reels in {tab} yet.</Text>
        }
      />

      {/* FULL-SCREEN REEL PLAYER MODAL WITH DELETE */}
      <Modal visible={!!selectedReel} animationType="slide" onRequestClose={() => setSelectedReel(null)}>
        <View style={{ flex: 1, backgroundColor: "#000" }}>
          {selectedReel ? <VideoCard item={selectedReel} isActive={true} currentUserId={me?.id} onRefresh={loadProfile} /> : null}
          <View style={styles.reelModalTopBar}>
            <TouchableOpacity onPress={() => setSelectedReel(null)} style={styles.reelModalBtn}>
              <TixoIcon name="back" size={22} color="#fff" />
            </TouchableOpacity>
            {(tab === "reels" || (selectedReel?.creator?.id && selectedReel.creator.id === me?.id)) ? (
              <TouchableOpacity
                onPress={() => handleDeleteReel(selectedReel.id)}
                style={[styles.reelModalBtn, { backgroundColor: "rgba(239,68,68,0.85)", flexDirection: "row", paddingHorizontal: 12, gap: 6, width: "auto" }]}
              >
                <TixoIcon name="trash" size={17} color="#fff" />
                <Text style={{ color: "#fff", fontWeight: "700", fontSize: 12 }}>Delete</Text>
              </TouchableOpacity>
            ) : null}
          </View>
        </View>
      </Modal>

      {/* 3-LINE INSTAGRAM-STYLE MENU MODAL */}
      <Modal visible={menuOpen} transparent animationType="slide">
        <TouchableOpacity style={styles.modalBackdrop} activeOpacity={1} onPress={() => setMenuOpen(false)}>
          <View style={[styles.sheet, { backgroundColor: theme.card }]}>
            <View style={styles.sheetHandle} />
            <Text style={[styles.sheetTitle, { color: theme.text }]}>Account & Settings</Text>

            <TouchableOpacity
              onPress={() => {
                setMenuOpen(false);
                setEditOpen(true);
              }}
              style={[styles.menuRow, { borderBottomColor: theme.border }]}
            >
              <TixoIcon name="edit" size={20} color={theme.text} />
              <Text style={[styles.menuText, { color: theme.text }]}>Edit Profile</Text>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => {
                setMenuOpen(false);
                setSettingsOpen(true);
              }}
              style={[styles.menuRow, { borderBottomColor: theme.border }]}
            >
              <TixoIcon name="settings" size={20} color={theme.text} />
              <Text style={[styles.menuText, { color: theme.text }]}>Settings & Privacy</Text>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => {
                setMenuOpen(false);
                setTab("saved");
              }}
              style={[styles.menuRow, { borderBottomColor: theme.border }]}
            >
              <TixoIcon name="bookmark" size={20} color={theme.text} />
              <Text style={[styles.menuText, { color: theme.text }]}>Saved Reels</Text>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => {
                setMenuOpen(false);
                nav.navigate("Wallet");
              }}
              style={[styles.menuRow, { borderBottomColor: theme.border }]}
            >
              <Text style={{ fontSize: 19 }}>🪙</Text>
              <Text style={[styles.menuText, { color: theme.text }]}>Coin Wallet & Earnings</Text>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => {
                setMenuOpen(false);
                nav.navigate("ModerationAppeal");
              }}
              style={[styles.menuRow, { borderBottomColor: theme.border }]}
            >
              <TixoIcon name="shield" size={20} color={theme.text} />
              <Text style={[styles.menuText, { color: theme.text }]}>Blue Tick & Moderation Appeals</Text>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={openInsights}
              style={[styles.menuRow, { borderBottomColor: theme.border }]}
            >
              <TixoIcon name="bar-chart" size={20} color={theme.primary} />
              <Text style={[styles.menuText, { color: theme.text }]}>Creator Insights & Charts</Text>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => {
                setMenuOpen(false);
                setSupportOpen(true);
              }}
              style={[styles.menuRow, { borderBottomColor: theme.border }]}
            >
              <TixoIcon name="headphones" size={20} color="#3B82F6" />
              <Text style={[styles.menuText, { color: theme.text }]}>Tixo AI Support (Help)</Text>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => {
                setMenuOpen(false);
                setPrivacyOpen(true);
              }}
              style={[styles.menuRow, { borderBottomColor: theme.border }]}
            >
              <TixoIcon name="lock" size={20} color="#10B981" />
              <Text style={[styles.menuText, { color: theme.text }]}>Chat Privacy Control</Text>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => {
                setMenuOpen(false);
                setReferOpen(true);
              }}
              style={[styles.menuRow, { borderBottomColor: theme.border }]}
            >
              <TixoIcon name="users" size={20} color={theme.text} />
              <Text style={[styles.menuText, { color: theme.text }]}>Refer & Earn (Invite Friends)</Text>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => {
                toggleTheme();
                setMenuOpen(false);
              }}
              style={[styles.menuRow, { borderBottomColor: theme.border }]}
            >
              <TixoIcon name={theme.mode === "dark" ? "sun" : "moon"} size={20} color={theme.text} />
              <Text style={[styles.menuText, { color: theme.text }]}>
                Switch to {theme.mode === "dark" ? "Light" : "Dark"} Mode
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => {
                setMenuOpen(false);
                logout();
              }}
              style={[styles.menuRow, { borderBottomWidth: 0 }]}
            >
              <TixoIcon name="logout" size={20} color={theme.danger} />
              <Text style={[styles.menuText, { color: theme.danger }]}>Logout</Text>
            </TouchableOpacity>
          </View>
        </TouchableOpacity>
      </Modal>

      {/* REFER & EARN MODAL */}
      <Modal visible={referOpen} transparent animationType="slide" onRequestClose={() => setReferOpen(false)}>
        <View style={styles.modalBackdrop}>
          <View style={[styles.sheet, { backgroundColor: theme.card }]}>
            <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
              <Text style={[styles.sheetTitle, { color: theme.text, marginBottom: 0 }]}>Refer & Earn on Tixo</Text>
              <TouchableOpacity onPress={() => setReferOpen(false)}>
                <TixoIcon name="close" size={22} color={theme.subtext} />
              </TouchableOpacity>
            </View>
            <Text style={{ color: theme.subtext, fontSize: 13, marginBottom: 14 }}>
              Apne dosto ko Tixo par invite karein! WhatsApp, Instagram ya kisi bhi app par apna referral code share karein.
            </Text>
            <View style={{ backgroundColor: theme.bg, borderWidth: 1, borderColor: theme.border, borderRadius: 12, padding: 14, alignItems: "center", marginBottom: 16 }}>
              <Text style={{ color: theme.subtext, fontSize: 11, fontWeight: "700" }}>YOUR REFERRAL CODE</Text>
              <Text style={{ color: theme.primary, fontSize: 20, fontWeight: "900", marginTop: 4 }}>
                TIXO-{(me?.username || "CREATOR").toUpperCase()}
              </Text>
            </View>
            <TouchableOpacity
              onPress={() =>
                Share.share({
                  message: `Join me on Tixo — India's short video & live creator app! Use my referral code TIXO-${(me?.username || "CREATOR").toUpperCase()} when you sign up. Download now: https://tixo-wlux.onrender.com`,
                })
              }
              style={[styles.saveBtn, { backgroundColor: theme.primary, flexDirection: "row", justifyContent: "center", gap: 8 }]}
            >
              <TixoIcon name="share" size={18} color="#fff" />
              <Text style={{ color: "#fff", fontWeight: "800" }}>Share on WhatsApp & Apps</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* EDIT PROFILE MODAL */}
      <Modal visible={editOpen} transparent animationType="slide">
        <View style={styles.modalBackdrop}>
          <View style={[styles.sheet, { backgroundColor: theme.card }]}>
            <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
              <Text style={[styles.sheetTitle, { color: theme.text, marginBottom: 0 }]}>Edit Profile</Text>
              <TouchableOpacity onPress={() => setEditOpen(false)}>
                <TixoIcon name="close" size={22} color={theme.subtext} />
              </TouchableOpacity>
            </View>

            <TouchableOpacity onPress={pickAvatarPhoto} style={{ alignSelf: "center", marginBottom: 14, alignItems: "center" }}>
              {editAvatarUrl ? (
                <Image source={{ uri: editAvatarUrl }} style={{ width: 74, height: 74, borderRadius: 37 }} />
              ) : (
                <View style={{ width: 74, height: 74, borderRadius: 37, backgroundColor: "#27272A", alignItems: "center", justifyContent: "center" }}>
                  <TixoIcon name="camera" size={26} color="#fff" />
                </View>
              )}
              <Text style={{ color: theme.primary, fontWeight: "700", fontSize: 13, marginTop: 6 }}>Change Profile Photo</Text>
            </TouchableOpacity>

            <Text style={[styles.inputLabel, { color: theme.subtext }]}>Name</Text>
            <TextInput
              value={editName}
              onChangeText={setEditName}
              style={[styles.input, { color: theme.text, borderColor: theme.border }]}
              placeholder="Your name"
              placeholderTextColor={theme.subtext}
            />

            <Text style={[styles.inputLabel, { color: theme.subtext }]}>Username</Text>
            <TextInput
              value={editUsername}
              onChangeText={setEditUsername}
              autoCapitalize="none"
              style={[styles.input, { color: theme.text, borderColor: theme.border }]}
              placeholder="username"
              placeholderTextColor={theme.subtext}
            />

            <Text style={[styles.inputLabel, { color: theme.subtext }]}>Bio</Text>
            <TextInput
              value={editBio}
              onChangeText={setEditBio}
              multiline
              style={[styles.input, { color: theme.text, borderColor: theme.border, minHeight: 70 }]}
              placeholder="Tell followers about yourself..."
              placeholderTextColor={theme.subtext}
            />

            <TouchableOpacity onPress={saveEditProfile} disabled={savingProfile} style={[styles.saveBtn, { backgroundColor: theme.primary }]}>
              <Text style={{ color: "#fff", fontWeight: "800" }}>{savingProfile ? "Saving..." : "Save Changes"}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* SETTINGS & PRIVACY MODAL */}
      <Modal visible={settingsOpen} transparent animationType="slide">
        <View style={styles.modalBackdrop}>
          <View style={[styles.sheet, { backgroundColor: theme.card }]}>
            <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
              <Text style={[styles.sheetTitle, { color: theme.text, marginBottom: 0 }]}>Settings & Privacy</Text>
              <TouchableOpacity onPress={() => setSettingsOpen(false)}>
                <TixoIcon name="close" size={22} color={theme.subtext} />
              </TouchableOpacity>
            </View>
            <View style={[styles.settingRow, { borderBottomColor: theme.border }]}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                <TixoIcon name="lock" size={18} color={theme.text} />
                <Text style={{ color: theme.text, fontWeight: "600" }}>Private Account</Text>
              </View>
              <Switch value={privateAccount} onValueChange={setPrivateAccount} trackColor={{ true: "#EC4899" }} />
            </View>
            <View style={[styles.settingRow, { borderBottomColor: theme.border }]}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                <TixoIcon name="bell" size={18} color={theme.text} />
                <Text style={{ color: theme.text, fontWeight: "600" }}>Push Notifications</Text>
              </View>
              <Switch value={pushNotifs} onValueChange={setPushNotifs} trackColor={{ true: "#EC4899" }} />
            </View>
            <Text style={{ color: theme.subtext, fontSize: 12, marginTop: 14, textAlign: "center" }}>
              Tixo App v2.0 • Connected to tixo-backend.onrender.com
            </Text>
          </View>
        </View>
      </Modal>

      {/* FOLLOWERS / FOLLOWING LIST MODAL */}
      <Modal visible={!!followModalType} transparent animationType="slide">
        <View style={styles.modalBackdrop}>
          <View style={[styles.sheet, { backgroundColor: theme.card, maxHeight: "75%" }]}>
            <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
              <Text style={[styles.sheetTitle, { color: theme.text, marginBottom: 0 }]}>
                {followModalType === "followers" ? "Followers" : "Following"}
              </Text>
              <TouchableOpacity onPress={() => setFollowModalType(null)}>
                <TixoIcon name="close" size={22} color={theme.subtext} />
              </TouchableOpacity>
            </View>
            {followLoading ? (
              <ActivityIndicator color={theme.primary} style={{ marginVertical: 24 }} />
            ) : (
              <ScrollView>
                {followList.map((u) => (
                  <View key={u.id} style={[styles.followRow, { borderBottomColor: theme.border }]}>
                    <View style={{ flex: 1 }}>
                      <Text style={{ color: theme.text, fontWeight: "700" }}>{u.full_name || u.username}</Text>
                      <Text style={{ color: theme.subtext, fontSize: 12 }}>@{u.username}</Text>
                    </View>
                    <TouchableOpacity
                      onPress={() => handleToggleFollowInList(u.id)}
                      style={[
                        styles.followToggleBtn,
                        { backgroundColor: u.is_following ? theme.bg : theme.primary, borderColor: theme.border },
                      ]}
                    >
                      <Text style={{ color: u.is_following ? theme.text : "#fff", fontWeight: "700", fontSize: 12 }}>
                        {u.is_following ? "Following" : "Follow"}
                      </Text>
                    </TouchableOpacity>
                  </View>
                ))}
                {followList.length === 0 && (
                  <Text style={{ color: theme.subtext, textAlign: "center", marginVertical: 24 }}>
                    No {followModalType} yet.
                  </Text>
                )}
              </ScrollView>
            )}
          </View>
        </View>
      </Modal>

      {/* Creator Insights & Analytics Charts Modal (in ☰ Menu) */}
      <Modal visible={insightsOpen} transparent animationType="slide" onRequestClose={() => setInsightsOpen(false)}>
        <View style={styles.modalBackdrop}>
          <View style={[styles.sheet, { backgroundColor: theme.card, maxHeight: "90%" }]}>
            <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
              <Text style={[styles.sheetTitle, { color: theme.text, marginBottom: 0 }]}>Creator Insights & Charts</Text>
              <TouchableOpacity onPress={() => setInsightsOpen(false)}>
                <TixoIcon name="close" size={22} color={theme.subtext} />
              </TouchableOpacity>
            </View>
            <ScrollView showsVerticalScrollIndicator={false}>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 14 }}>
                {[
                  { label: "Total Views", val: insightsData?.total_views ?? 0 },
                  { label: "Followers", val: insightsData?.followers_count ?? me?.followers_count ?? 0 },
                  { label: "Total Likes", val: insightsData?.total_likes ?? 0 },
                  { label: "Earned Income", val: `🪙 ${insightsData?.wallet?.total_earned_coins ?? 0}` },
                ].map((k) => (
                  <View key={k.label} style={{ width: "48%", backgroundColor: theme.bg, borderWidth: 1, borderColor: theme.border, borderRadius: 12, padding: 12 }}>
                    <Text style={{ color: theme.subtext, fontSize: 11, fontWeight: "700" }}>{k.label}</Text>
                    <Text style={{ color: theme.text, fontSize: 18, fontWeight: "900", marginTop: 4 }}>{k.val}</Text>
                  </View>
                ))}
              </View>

              <Text style={{ color: theme.text, fontWeight: "800", fontSize: 14, marginBottom: 8 }}>7-Day Views Chart</Text>
              <View style={{ flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between", height: 110, backgroundColor: theme.bg, padding: 12, borderRadius: 12, borderWidth: 1, borderColor: theme.border, marginBottom: 14 }}>
                {(() => {
                  const arr = insightsData?.daily_views || [];
                  const maxV = Math.max(1, ...arr.map((x: any) => x.value || 0));
                  return arr.map((d: any) => (
                    <View key={d.label} style={{ alignItems: "center", flex: 1 }}>
                      <Text style={{ color: theme.subtext, fontSize: 9, marginBottom: 2 }}>{d.value}</Text>
                      <View style={{ width: 14, height: Math.max(6, Math.round((d.value / maxV) * 62)), backgroundColor: theme.primary, borderRadius: 4 }} />
                      <Text style={{ color: theme.subtext, fontSize: 9, marginTop: 4 }}>{d.label.split(" ")[0]}</Text>
                    </View>
                  ));
                })()}
              </View>

              <Text style={{ color: theme.text, fontWeight: "800", fontSize: 14, marginBottom: 8 }}>7-Day Income Chart (🪙)</Text>
              <View style={{ flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between", height: 110, backgroundColor: theme.bg, padding: 12, borderRadius: 12, borderWidth: 1, borderColor: theme.border, marginBottom: 14 }}>
                {(() => {
                  const arr = insightsData?.daily_income || [];
                  const maxI = Math.max(1, ...arr.map((x: any) => x.value || 0));
                  return arr.map((d: any) => (
                    <View key={d.label} style={{ alignItems: "center", flex: 1 }}>
                      <Text style={{ color: "#F59E0B", fontSize: 9, marginBottom: 2 }}>{d.value}</Text>
                      <View style={{ width: 14, height: Math.max(6, Math.round((d.value / maxI) * 62)), backgroundColor: "#F59E0B", borderRadius: 4 }} />
                      <Text style={{ color: theme.subtext, fontSize: 9, marginTop: 4 }}>{d.label.split(" ")[0]}</Text>
                    </View>
                  ));
                })()}
              </View>

              <Text style={{ color: theme.text, fontWeight: "800", fontSize: 14, marginBottom: 8 }}>Audience Locations (Kahan se log dekh rahe hain)</Text>
              <View style={{ backgroundColor: theme.bg, borderRadius: 12, borderWidth: 1, borderColor: theme.border, padding: 12, marginBottom: 12 }}>
                {(insightsData?.viewer_locations || []).length === 0 ? (
                  <Text style={{ color: theme.subtext, fontSize: 12 }}>Views aane par viewer locations yahan dikhengi.</Text>
                ) : (
                  (insightsData?.viewer_locations || []).map((loc: any) => (
                    <View key={loc.location} style={{ flexDirection: "row", justifyContent: "space-between", paddingVertical: 6 }}>
                      <Text style={{ color: theme.text, fontWeight: "600" }}>{loc.location}</Text>
                      <Text style={{ color: theme.primary, fontWeight: "800" }}>{loc.views} views</Text>
                    </View>
                  ))
                )}
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Tixo AI Support Modal (in ☰ Menu) */}
      <Modal visible={supportOpen} transparent animationType="slide" onRequestClose={() => setSupportOpen(false)}>
        <View style={styles.modalBackdrop}>
          <View style={[styles.sheet, { backgroundColor: theme.card, height: "88%" }]}>
            <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
              <Text style={[styles.sheetTitle, { color: theme.text, marginBottom: 0 }]}>Tixo AI Support (24x7)</Text>
              <TouchableOpacity onPress={() => setSupportOpen(false)}>
                <TixoIcon name="close" size={22} color={theme.subtext} />
              </TouchableOpacity>
            </View>
            <ScrollView ref={supportScrollRef} style={{ flex: 1, marginBottom: 10 }} onContentSizeChange={() => supportScrollRef.current?.scrollToEnd({ animated: true })}>
              {supportMsgs.map((m, idx) => (
                <View
                  key={idx}
                  style={{
                    alignSelf: m.from === "user" ? "flex-end" : "flex-start",
                    backgroundColor: m.from === "user" ? theme.primary : theme.bg,
                    borderWidth: m.from === "ai" ? 1 : 0,
                    borderColor: theme.border,
                    padding: 12,
                    borderRadius: 14,
                    marginBottom: 8,
                    maxWidth: "85%",
                  }}
                >
                  <Text style={{ color: m.from === "user" ? "#fff" : theme.text, fontSize: 13.5, lineHeight: 19 }}>{m.text}</Text>
                </View>
              ))}
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 6 }}>
                {supportSuggestions.map((s) => (
                  <TouchableOpacity
                    key={s}
                    onPress={() => sendSupportQuestion(s)}
                    style={{ backgroundColor: theme.bg, borderWidth: 1, borderColor: theme.primary, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 12 }}
                  >
                    <Text style={{ color: theme.primary, fontSize: 11, fontWeight: "700" }}>{s}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </ScrollView>
            <View style={{ flexDirection: "row", gap: 8, alignItems: "center" }}>
              <TextInput
                value={supportQuery}
                onChangeText={setSupportQuery}
                placeholder="Tixo ke baare me kuch bhi puchhein..."
                placeholderTextColor={theme.subtext}
                style={{ flex: 1, backgroundColor: theme.bg, color: theme.text, borderWidth: 1, borderColor: theme.border, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 10 }}
              />
              <TouchableOpacity onPress={() => sendSupportQuestion()} style={{ backgroundColor: theme.primary, width: 42, height: 42, borderRadius: 21, alignItems: "center", justifyContent: "center" }}>
                <TixoIcon name="send" size={18} color="#fff" />
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Private Account Chat Control Modal (in ☰ Menu) */}
      <Modal visible={privacyOpen} transparent animationType="fade" onRequestClose={() => setPrivacyOpen(false)}>
        <View style={styles.modalBackdrop}>
          <View style={[styles.sheet, { backgroundColor: theme.card }]}>
            <Text style={[styles.sheetTitle, { color: theme.text }]}>Who Can Message You?</Text>
            {[
              { key: "everyone", label: "Everyone" },
              { key: "followers", label: "Followers Only (Others go to Message Requests)" },
              { key: "nobody", label: "Nobody (Private Chat Locked)" },
            ].map((opt) => (
              <TouchableOpacity
                key={opt.key}
                onPress={() => updateChatPrivacy(opt.key)}
                style={[styles.menuRow, { borderBottomColor: theme.border, justifyContent: "space-between" }]}
              >
                <Text style={[styles.menuText, { color: theme.text, flex: 1 }]}>{opt.label}</Text>
                {(me?.allow_messages_from || "everyone") === opt.key && <TixoIcon name="check" size={18} color={theme.primary} />}
              </TouchableOpacity>
            ))}
            <TouchableOpacity onPress={() => setPrivacyOpen(false)} style={{ marginTop: 12, alignItems: "center" }}>
              <Text style={{ color: theme.subtext, fontWeight: "700" }}>Close</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  guestContainer: { flex: 1, justifyContent: "center", alignItems: "center", padding: 28 },
  guestAvatar: { width: 80, height: 80, borderRadius: 40, backgroundColor: "#18181B", alignItems: "center", justifyContent: "center", marginBottom: 14 },
  guestTitle: { fontSize: 22, fontWeight: "800", marginBottom: 8 },
  loginBtn: { backgroundColor: "#EC4899", paddingHorizontal: 22, paddingVertical: 13, borderRadius: 14 },
  topRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingHorizontal: 16, paddingTop: 18, paddingBottom: 8 },
  topIconBtn: { width: 34, height: 34, alignItems: "center", justifyContent: "center" },
  topUsername: { fontSize: 16, fontWeight: "800", maxWidth: 180 },
  header: { flexDirection: "row", paddingHorizontal: 16, paddingVertical: 12, alignItems: "center", gap: 14 },
  avatarRing: { width: 78, height: 78, borderRadius: 39, borderWidth: 2.5, borderColor: "#EC4899", padding: 3 },
  avatarImg: { width: "100%", height: "100%", borderRadius: 36 },
  name: { fontSize: 19, fontWeight: "800" },
  statsRow: { flexDirection: "row", justifyContent: "space-around", paddingVertical: 10 },
  statBox: { alignItems: "center", paddingHorizontal: 14, paddingVertical: 4 },
  statNum: { fontSize: 18, fontWeight: "800" },
  actionsRow: { flexDirection: "row", gap: 10, paddingHorizontal: 16, marginVertical: 8 },
  actionBtn: { flex: 1, paddingVertical: 11, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  tabsRow: { flexDirection: "row", borderBottomWidth: 1, marginTop: 10 },
  tabBtn: { flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, paddingVertical: 12 },
  gridItem: { flex: 1 / 3, height: 195, margin: 2, borderRadius: 8, overflow: "hidden", justifyContent: "flex-end", padding: 6 },
  reelModalTopBar: { position: "absolute", top: 18, left: 14, right: 14, flexDirection: "row", justifyContent: "space-between", alignItems: "center", zIndex: 30 },
  reelModalBtn: { width: 38, height: 38, borderRadius: 19, backgroundColor: "rgba(0,0,0,0.55)", alignItems: "center", justifyContent: "center" },
  gridOverlay: { flexDirection: "row", alignItems: "center", gap: 4, backgroundColor: "rgba(0,0,0,0.45)", alignSelf: "flex-start", paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6 },
  modalBackdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.65)", justifyContent: "flex-end" },
  sheet: { borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 20 },
  sheetHandle: { width: 42, height: 4, borderRadius: 2, backgroundColor: "#52525B", alignSelf: "center", marginBottom: 14 },
  sheetTitle: { fontSize: 18, fontWeight: "800", marginBottom: 12 },
  menuRow: { flexDirection: "row", alignItems: "center", gap: 14, paddingVertical: 14, borderBottomWidth: 1 },
  menuText: { fontSize: 15, fontWeight: "600" },
  inputLabel: { fontSize: 12, fontWeight: "700", marginBottom: 4 },
  input: { borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, marginBottom: 12, fontSize: 14 },
  saveBtn: { paddingVertical: 13, borderRadius: 12, alignItems: "center", marginTop: 4 },
  settingRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingVertical: 14, borderBottomWidth: 1 },
  followRow: { flexDirection: "row", alignItems: "center", paddingVertical: 12, borderBottomWidth: 1 },
  followToggleBtn: { paddingHorizontal: 14, paddingVertical: 7, borderRadius: 10, borderWidth: 1 },
});
