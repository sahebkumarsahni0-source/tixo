import { useNavigation } from "@react-navigation/native";
import React, { useEffect, useState } from "react";
import {
  Alert,
  Dimensions,
  Image,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { useAppTheme, useAuth } from "../../App";
import { BlueTickBadge } from "../components/BlueTickBadge";
import { api, API_BASE_URL } from "../services/api";

const { width } = Dimensions.get("window");
const GRID_ITEM_W = (width - 6) / 3;

export const ProfileScreen: React.FC = () => {
  const { theme, toggleTheme } = useAppTheme();
  const { isAuthed, openPhoneLogin, logout } = useAuth();
  const nav = useNavigation<any>();

  const [me, setMe] = useState<any>(null);
  const [activeTab, setActiveTab] = useState<"reels" | "liked" | "saved">("reels");
  const [gridVideos, setGridVideos] = useState<any[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [blueModal, setBlueModal] = useState(false);
  const [docType, setDocType] = useState("PAN");
  const [docNum, setDocNum] = useState("");
  const [reason, setReason] = useState("");

  const load = async () => {
    if (!isAuthed) return;
    try {
      const [uRes, nRes] = await Promise.all([api.getMe(), api.getNotifications()]);
      setMe(uRes.data);
      const notifs = nRes.data.results || nRes.data || [];
      setUnreadCount(notifs.filter((n: any) => !n.is_read).length);
      const reelsRes = await api.getProfileReelsTab(uRes.data.username, activeTab);
      setGridVideos(reelsRes.data.results || reelsRes.data || []);
    } catch {}
  };

  useEffect(() => {
    load();
  }, [isAuthed, activeTab]);

  if (!isAuthed) {
    return (
      <View style={[styles.guestBox, { backgroundColor: theme.bg }]}>
        <Text style={[styles.guestTitle, { color: theme.text }]}>Sign In to Your Creator Profile</Text>
        <Text style={{ color: theme.subtext, textAlign: "center", marginBottom: 20 }}>
          Apne Reels, Followers, Coins (1 Coin = ₹1) aur Verification Badges dekhne ke liye mobile number se login karein.
        </Text>
        <TouchableOpacity onPress={openPhoneLogin} style={[styles.primaryBtn, { backgroundColor: theme.primary }]}>
          <Text style={{ color: "#fff", fontWeight: "800" }}>Login with Mobile Number</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const submitBlueTick = async () => {
    if (!docNum.trim() || !reason.trim()) return Alert.alert("Required", "Enter document number and reason");
    try {
      await api.applyBlueTick({ category: "creator", document_type: docType, document_number_masked: docNum, reason });
      setBlueModal(false);
      Alert.alert("Submitted", "Your Blue Tick request has been sent to Admin.");
    } catch (e: any) {
      Alert.alert("Error", e.response?.data?.detail || "Could not submit request");
    }
  };

  const hostBase = API_BASE_URL.replace("/api/v1", "");

  return (
    <ScrollView style={[styles.container, { backgroundColor: theme.bg }]}>
      {/* Top Header: Bell with Badge + Menu */}
      <View style={styles.topHeader}>
        <TouchableOpacity onPress={toggleTheme}>
          <Text style={{ color: theme.subtext, fontSize: 13 }}>{theme.mode === "dark" ? "☀️ Light" : "🌙 Dark"}</Text>
        </TouchableOpacity>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 16 }}>
          <TouchableOpacity onPress={() => nav.navigate("NotificationsModal")} style={{ position: "relative" }}>
            <Text style={{ fontSize: 22 }}>🔔</Text>
            {unreadCount > 0 && (
              <View style={styles.notifBadge}>
                <Text style={styles.notifBadgeText}>{unreadCount}</Text>
              </View>
            )}
          </TouchableOpacity>
          <TouchableOpacity onPress={() => nav.navigate("ModerationAppeal")}>
            <Text style={{ color: theme.text, fontSize: 22 }}>☰</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Profile Header matching screenshot */}
      <View style={styles.profileRow}>
        <View style={styles.avatarRing}>
          <View style={styles.avatarInner}>
            <Text style={{ color: "#fff", fontSize: 28, fontWeight: "900" }}>
              {(me?.username?.[0] || "C").toUpperCase()}
            </Text>
          </View>
        </View>
        <View style={{ flex: 1, marginLeft: 14 }}>
          <View style={{ flexDirection: "row", alignItems: "center" }}>
            <Text style={[styles.fullName, { color: theme.text }]}>{me?.full_name || me?.username}</Text>
            <BlueTickBadge visible={me?.is_verified_blue_tick} tier={me?.verification_tier} size={18} />
          </View>
          <Text style={{ color: theme.subtext, marginBottom: 4 }}>@{me?.username}</Text>
          <Text style={{ color: theme.text, fontSize: 13 }}>{me?.bio || "Tech Lover | Developer | Reels Creator 🚀"}</Text>
        </View>
      </View>

      {/* 3 Stats: Reels | Followers | Following */}
      <View style={styles.statsRow}>
        <View style={styles.statBox}>
          <Text style={[styles.statNum, { color: theme.text }]}>{gridVideos.length}</Text>
          <Text style={{ color: theme.subtext, fontSize: 12 }}>Reels</Text>
        </View>
        <View style={[styles.divider, { backgroundColor: theme.border }]} />
        <View style={styles.statBox}>
          <Text style={[styles.statNum, { color: theme.text }]}>{me?.followers_count || 0}</Text>
          <Text style={{ color: theme.subtext, fontSize: 12 }}>Followers</Text>
        </View>
        <View style={[styles.divider, { backgroundColor: theme.border }]} />
        <View style={styles.statBox}>
          <Text style={[styles.statNum, { color: theme.text }]}>{me?.following_count || 0}</Text>
          <Text style={{ color: theme.subtext, fontSize: 12 }}>Following</Text>
        </View>
      </View>

      {/* Action Buttons Row */}
      <View style={styles.actionRow}>
        <TouchableOpacity onPress={() => nav.navigate("Wallet")} style={[styles.followActionBtn, { backgroundColor: theme.primary }]}>
          <Text style={{ color: "#fff", fontWeight: "800" }}>🪙 Coin Wallet</Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={() => nav.navigate("Chat")} style={[styles.msgActionBtn, { backgroundColor: theme.card, borderColor: theme.border }]}>
          <Text style={{ color: theme.text, fontWeight: "700" }}>💬 Message</Text>
        </TouchableOpacity>
        <TouchableOpacity
          onPress={() => setBlueModal(true)}
          style={[styles.iconActionBtn, { backgroundColor: theme.card, borderColor: theme.border }]}
        >
          <Text style={{ color: theme.blueTick, fontWeight: "800" }}>✓</Text>
        </TouchableOpacity>
      </View>

      {/* Creator Center Banner */}
      <TouchableOpacity onPress={() => nav.navigate("Wallet")} style={[styles.creatorCenter, { backgroundColor: theme.card, borderColor: theme.border }]}>
        <Text style={{ fontSize: 24, marginRight: 12 }}>👑</Text>
        <View style={{ flex: 1 }}>
          <Text style={{ color: theme.text, fontWeight: "800" }}>Creator Center</Text>
          <Text style={{ color: theme.subtext, fontSize: 12 }}>Track your reels performance & earn coins (1 Coin = ₹1)</Text>
        </View>
        <Text style={{ color: theme.subtext, fontSize: 18 }}>›</Text>
      </TouchableOpacity>

      {/* ONLY REELS Tabs: Reels | Liked | Saved (Zero Photo Posts) */}
      <View style={[styles.tabsRow, { borderBottomColor: theme.border }]}>
        {(["reels", "liked", "saved"] as const).map((t) => (
          <TouchableOpacity
            key={t}
            onPress={() => setActiveTab(t)}
            style={[styles.tabItem, activeTab === t && { borderBottomColor: theme.primary, borderBottomWidth: 2 }]}
          >
            <Text style={{ color: activeTab === t ? theme.text : theme.subtext, fontWeight: "700", textTransform: "capitalize" }}>
              {t === "reels" ? "🎬 Reels" : t === "liked" ? "🤍 Liked" : "🔖 Saved"}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {/* 3-Column Reels Grid */}
      <View style={styles.grid}>
        {gridVideos.map((v) => (
          <View key={v.id} style={[styles.gridTile, { backgroundColor: theme.card }]}>
            {v.thumbnail ? (
              <Image source={{ uri: v.thumbnail.startsWith("http") ? v.thumbnail : `${hostBase}${v.thumbnail}` }} style={StyleSheet.absoluteFill} />
            ) : (
              <View style={styles.placeholderTile}>
                <Text style={{ color: theme.subtext, fontSize: 11 }}>{v.caption?.slice(0, 18) || "Reel"}</Text>
              </View>
            )}
            <Text style={styles.viewCount}>▶ {v.views_count || 0}</Text>
          </View>
        ))}
      </View>

      <TouchableOpacity onPress={logout} style={{ margin: 20, alignItems: "center" }}>
        <Text style={{ color: theme.danger, fontWeight: "700" }}>Logout (All Reels & Coins stay saved)</Text>
      </TouchableOpacity>

      <Modal visible={blueModal} transparent animationType="slide">
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { backgroundColor: theme.card }]}>
            <Text style={{ color: theme.text, fontSize: 18, fontWeight: "800", marginBottom: 10 }}>
              Verification Badge (1K Ujla Blue • 5K Red • 10K Blue)
            </Text>
            <TextInput value={docType} onChangeText={setDocType} placeholder="Document Type (PAN / Aadhaar)" placeholderTextColor={theme.subtext} style={[styles.input, { color: theme.text, borderColor: theme.border }]} />
            <TextInput value={docNum} onChangeText={setDocNum} placeholder="Masked ID (e.g. ABCDE****F)" placeholderTextColor={theme.subtext} style={[styles.input, { color: theme.text, borderColor: theme.border }]} />
            <TextInput value={reason} onChangeText={setReason} placeholder="Reason for Blue Tick verification" placeholderTextColor={theme.subtext} multiline style={[styles.input, { color: theme.text, borderColor: theme.border, minHeight: 70 }]} />
            <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
              <TouchableOpacity onPress={() => setBlueModal(false)} style={{ padding: 12 }}>
                <Text style={{ color: theme.subtext }}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={submitBlueTick} style={{ backgroundColor: theme.blueTick, padding: 12, borderRadius: 8 }}>
                <Text style={{ color: "#fff", fontWeight: "700" }}>Apply</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  guestBox: { flex: 1, justifyContent: "center", alignItems: "center", padding: 24 },
  guestTitle: { fontSize: 20, fontWeight: "800", marginBottom: 8 },
  primaryBtn: { paddingVertical: 14, paddingHorizontal: 24, borderRadius: 12 },
  topHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingHorizontal: 16, paddingTop: 14 },
  notifBadge: { position: "absolute", top: -4, right: -6, backgroundColor: "#EF4444", borderRadius: 10, paddingHorizontal: 5, paddingVertical: 1 },
  notifBadgeText: { color: "#fff", fontSize: 10, fontWeight: "800" },
  profileRow: { flexDirection: "row", alignItems: "center", padding: 16 },
  avatarRing: { width: 82, height: 82, borderRadius: 41, padding: 3, backgroundColor: "#EC4899" },
  avatarInner: { flex: 1, borderRadius: 38, backgroundColor: "#1E293B", alignItems: "center", justifyContent: "center" },
  fullName: { fontSize: 20, fontWeight: "800" },
  statsRow: { flexDirection: "row", justifyContent: "space-around", alignItems: "center", paddingVertical: 10 },
  statBox: { alignItems: "center" },
  statNum: { fontSize: 18, fontWeight: "800" },
  divider: { width: 1, height: 26 },
  actionRow: { flexDirection: "row", paddingHorizontal: 16, gap: 8, marginTop: 6 },
  followActionBtn: { flex: 1, paddingVertical: 11, borderRadius: 10, alignItems: "center" },
  msgActionBtn: { flex: 1, paddingVertical: 11, borderRadius: 10, alignItems: "center", borderWidth: 1 },
  iconActionBtn: { width: 44, borderRadius: 10, alignItems: "center", justifyContent: "center", borderWidth: 1 },
  creatorCenter: { flexDirection: "row", alignItems: "center", margin: 16, padding: 14, borderRadius: 14, borderWidth: 1 },
  tabsRow: { flexDirection: "row", borderBottomWidth: 1 },
  tabItem: { flex: 1, alignItems: "center", paddingVertical: 12 },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 2 },
  gridTile: { width: GRID_ITEM_W, height: GRID_ITEM_W * 1.45, justifyContent: "flex-end", padding: 6 },
  placeholderTile: { ...StyleSheet.absoluteFillObject, justifyContent: "center", alignItems: "center", padding: 6 },
  viewCount: { color: "#fff", fontSize: 11, fontWeight: "800", textShadowColor: "#000", textShadowRadius: 4 },
  modalBackdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.7)", justifyContent: "center", padding: 20 },
  modalCard: { borderRadius: 16, padding: 20 },
  input: { borderWidth: 1, borderRadius: 10, padding: 10, marginBottom: 10 },
});
