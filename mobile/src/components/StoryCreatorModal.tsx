import React, { useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { launchCamera, launchImageLibrary } from "react-native-image-picker";
import Video from "react-native-video";
import { api } from "../services/api";
import { TixoIcon } from "./TixoIcon";

interface Props {
  visible: boolean;
  onClose: () => void;
  onPublished: () => void;
}

const BG_PALETTES = ["#1E1B4B", "#EC4899", "#7C3AED", "#F97316", "#0F172A", "#0D9488"];
const TEXT_COLORS = ["#FFFFFF", "#FDE047", "#F472B6", "#38BDF8", "#000000"];
const FILTERS = [
  { key: "normal", label: "Normal", tint: "" },
  { key: "warm", label: "Warm", tint: "rgba(245,158,11,0.18)" },
  { key: "cool", label: "Cool", tint: "rgba(59,130,246,0.18)" },
  { key: "vivid", label: "Vivid", tint: "rgba(236,72,153,0.16)" },
  { key: "bw", label: "B&W", tint: "rgba(15,23,42,0.42)" },
];
const AUDIENCES: { key: "everyone" | "followers" | "close_friends" | "custom"; label: string }[] = [
  { key: "everyone", label: "Everyone" },
  { key: "followers", label: "Followers" },
  { key: "close_friends", label: "Close Friends" },
  { key: "custom", label: "Custom" },
];
const QUICK_STICKERS = ["🔥 Viral", "✨ TIXO", "❤️ Love", "📍 Live Now", "#Trending", "🎵 Vibe"];

export const StoryCreatorModal: React.FC<Props> = ({ visible, onClose, onPublished }) => {
  const [step, setStep] = useState<"choose" | "editor" | "publish">("choose");
  const [storyType, setStoryType] = useState<"photo" | "video" | "text" | "collage">("photo");
  const [assets, setAssets] = useState<any[]>([]);
  const [textContent, setTextContent] = useState("");
  const [bgColor, setBgColor] = useState("#1E1B4B");
  const [textColor, setTextColor] = useState("#FFFFFF");
  const [fontSize, setFontSize] = useState(26);
  const [bold, setBold] = useState(true);
  const [italic, setItalic] = useState(false);
  const [filterIdx, setFilterIdx] = useState(0);
  const [musicTitle, setMusicTitle] = useState("");
  const [location, setLocation] = useState("");
  const [caption, setCaption] = useState("");
  const [stickers, setStickers] = useState<string[]>([]);
  const [audience, setAudience] = useState<"everyone" | "followers" | "close_friends" | "custom">("everyone");
  const [saveToArchive, setSaveToArchive] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  const reset = () => {
    setStep("choose");
    setAssets([]);
    setTextContent("");
    setBgColor("#1E1B4B");
    setTextColor("#FFFFFF");
    setFilterIdx(0);
    setMusicTitle("");
    setLocation("");
    setCaption("");
    setStickers([]);
    setAudience("everyone");
    setSaveToArchive(true);
    setErrorMsg("");
    setUploading(false);
  };

  const closeAll = () => {
    reset();
    onClose();
  };

  const pickCamera = async (mediaType: "photo" | "video") => {
    const res = await launchCamera({ mediaType, videoQuality: "high", durationLimit: 60 });
    if (res.assets && res.assets.length > 0) {
      setStoryType(mediaType);
      setAssets(res.assets);
      setStep("editor");
    }
  };

  const pickGallery = async (multiple = false) => {
    const res = await launchImageLibrary({
      mediaType: multiple ? "photo" : "mixed",
      selectionLimit: multiple ? 6 : 1,
    });
    if (res.assets && res.assets.length > 0) {
      if (multiple && res.assets.length > 1) {
        setStoryType("collage");
      } else {
        const first = res.assets[0];
        setStoryType(first.type?.startsWith("video") ? "video" : "photo");
      }
      setAssets(res.assets);
      setStep("editor");
    }
  };

  const toggleSticker = (st: string) => {
    setStickers((prev) => (prev.includes(st) ? prev.filter((x) => x !== st) : [...prev, st]));
  };

  const uploadToCloudinaryIfConfigured = async (asset: any): Promise<string> => {
    try {
      const cfgRes = await api.getUploadConfig();
      const cloud = cfgRes.data?.cloudinary_cloud_name;
      const preset = cfgRes.data?.cloudinary_upload_preset;
      if (cloud && preset) {
        const isVid = asset.type?.startsWith("video") || storyType === "video";
        const form = new FormData();
        form.append("file", {
          uri: asset.uri,
          type: asset.type || (isVid ? "video/mp4" : "image/jpeg"),
          name: asset.fileName || (isVid ? "story.mp4" : "story.jpg"),
        } as any);
        form.append("upload_preset", preset);
        const r = await fetch(`https://api.cloudinary.com/v1_1/${cloud}/${isVid ? "video" : "image"}/upload`, {
          method: "POST",
          body: form,
        });
        const j = await r.json();
        if (j?.secure_url) return j.secure_url;
      }
    } catch {}
    return "";
  };

  const publishStory = async () => {
    setUploading(true);
    setErrorMsg("");
    try {
      const activeFilter = FILTERS[filterIdx];
      const style_data = {
        bgColor,
        textColor,
        fontSize,
        bold,
        italic,
        filter: activeFilter.key,
        filterTint: activeFilter.tint,
        stickers,
      };
      const music_data = musicTitle.trim() ? { title: musicTitle.trim(), artist: "" } : {};

      if (storyType === "text") {
        await api.createStory({
          story_type: "text",
          text_content: textContent.trim() || "Hello TIXO!",
          caption: caption.trim(),
          style_data,
          music_data,
          location: location.trim(),
          audience,
          save_to_archive: saveToArchive,
          duration_seconds: 5,
        });
      } else {
        const mediaItems: any[] = [];
        let cloudFailed = false;
        for (const a of assets) {
          const cloudUrl = await uploadToCloudinaryIfConfigured(a);
          if (cloudUrl) {
            mediaItems.push({
              media_type: a.type?.startsWith("video") ? "video" : "image",
              media_url: cloudUrl,
              duration_seconds: Math.min(60, Math.round(a.duration || 5)),
            });
          } else {
            cloudFailed = true;
          }
        }

        if (!cloudFailed && mediaItems.length > 0) {
          await api.createStory({
            story_type: storyType,
            text_content: textContent.trim(),
            caption: caption.trim(),
            style_data,
            music_data,
            location: location.trim(),
            audience,
            save_to_archive: saveToArchive,
            duration_seconds: mediaItems[0].duration_seconds || 5,
            media_items: mediaItems,
          });
        } else {
          // Multipart fallback directly to backend
          const fd = new FormData();
          fd.append("story_type", storyType);
          fd.append("text_content", textContent.trim());
          fd.append("caption", caption.trim());
          fd.append("style_data", JSON.stringify(style_data));
          fd.append("music_data", JSON.stringify(music_data));
          fd.append("location", location.trim());
          fd.append("audience", audience);
          fd.append("save_to_archive", saveToArchive ? "true" : "false");
          assets.forEach((a) => {
            fd.append("files", {
              uri: a.uri,
              type: a.type || (storyType === "video" ? "video/mp4" : "image/jpeg"),
              name: a.fileName || (storyType === "video" ? "story.mp4" : "story.jpg"),
            } as any);
          });
          await api.createStory(fd, true);
        }
      }

      Alert.alert("Published", "Your Story is live for 24 hours!");
      reset();
      onPublished();
      onClose();
    } catch (e: any) {
      setErrorMsg(e?.response?.data?.detail || "Upload failed. Tap Retry to try again.");
    } finally {
      setUploading(false);
    }
  };

  if (!visible) return null;
  const activeFilter = FILTERS[filterIdx];

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={closeAll}>
      <View style={styles.root}>
        {/* Header */}
        <View style={styles.header}>
          <TouchableOpacity onPress={step === "choose" ? closeAll : () => setStep(step === "publish" ? "editor" : "choose")}>
            <TixoIcon name="close" size={24} color="#fff" />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>
            {step === "choose" ? "Create Story" : step === "editor" ? "Edit Story" : "Share Story"}
          </Text>
          {step === "editor" ? (
            <TouchableOpacity onPress={() => setStep("publish")} style={styles.nextBtn}>
              <Text style={{ color: "#fff", fontWeight: "800" }}>Next</Text>
            </TouchableOpacity>
          ) : (
            <View style={{ width: 52 }} />
          )}
        </View>

        {/* STEP 1: Choose Creation Mode */}
        {step === "choose" && (
          <View style={styles.chooseGrid}>
            <TouchableOpacity onPress={() => pickCamera("photo")} style={styles.modeCard}>
              <TixoIcon name="camera" size={30} color="#EC4899" />
              <Text style={styles.modeTitle}>Camera Photo</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={() => pickCamera("video")} style={styles.modeCard}>
              <TixoIcon name="video" size={30} color="#A855F7" />
              <Text style={styles.modeTitle}>Camera Video</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={() => pickGallery(false)} style={styles.modeCard}>
              <TixoIcon name="gallery" size={30} color="#38BDF8" />
              <Text style={styles.modeTitle}>Gallery</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={() => pickGallery(true)} style={styles.modeCard}>
              <TixoIcon name="grid" size={30} color="#F97316" />
              <Text style={styles.modeTitle}>Collage (2–6)</Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => {
                setStoryType("text");
                setAssets([]);
                setStep("editor");
              }}
              style={[styles.modeCard, { width: "100%", borderColor: "#EC4899" }]}
            >
              <Text style={{ fontSize: 28, color: "#fff", fontWeight: "900" }}>Aa</Text>
              <Text style={styles.modeTitle}>Text Story</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* STEP 2: Story Editor */}
        {step === "editor" && (
          <ScrollView contentContainerStyle={{ paddingBottom: 40 }}>
            <View style={[styles.previewBox, { backgroundColor: bgColor }]}>
              {storyType === "video" && assets[0]?.uri ? (
                <Video source={{ uri: assets[0].uri }} style={StyleSheet.absoluteFillObject} resizeMode="contain" repeat muted />
              ) : storyType === "collage" && assets.length > 1 ? (
                <View style={styles.collagePreview}>
                  {assets.slice(0, 6).map((a, i) => (
                    <Image key={i} source={{ uri: a.uri }} style={{ width: "49%", height: assets.length <= 2 ? "100%" : "49%", borderRadius: 8 }} />
                  ))}
                </View>
              ) : assets[0]?.uri ? (
                <Image source={{ uri: assets[0].uri }} style={StyleSheet.absoluteFillObject} resizeMode="contain" />
              ) : null}

              {!!activeFilter.tint && (
                <View pointerEvents="none" style={[StyleSheet.absoluteFillObject, { backgroundColor: activeFilter.tint }]} />
              )}

              <Text
                style={{
                  color: textColor,
                  fontSize,
                  fontWeight: bold ? "800" : "500",
                  fontStyle: italic ? "italic" : "normal",
                  textAlign: "center",
                  paddingHorizontal: 20,
                  textShadowColor: "rgba(0,0,0,0.6)",
                  textShadowRadius: 6,
                }}
              >
                {textContent || (storyType === "text" ? "Type your story..." : "")}
              </Text>
            </View>

            <View style={styles.controlsPad}>
              <TextInput
                value={textContent}
                onChangeText={setTextContent}
                placeholder="Add text overlay..."
                placeholderTextColor="#94A3B8"
                multiline
                style={styles.input}
              />

              {/* Background Palette (Text Story) */}
              {storyType === "text" && (
                <>
                  <Text style={styles.label}>Background</Text>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
                    {BG_PALETTES.map((c) => (
                      <TouchableOpacity
                        key={c}
                        onPress={() => setBgColor(c)}
                        style={[styles.colorDot, { backgroundColor: c, borderWidth: bgColor === c ? 3 : 1, borderColor: "#fff" }]}
                      />
                    ))}
                  </ScrollView>
                </>
              )}

              {/* Text Color & Style */}
              <Text style={styles.label}>Text Style</Text>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 10 }}>
                {TEXT_COLORS.map((c) => (
                  <TouchableOpacity
                    key={c}
                    onPress={() => setTextColor(c)}
                    style={[styles.colorDot, { backgroundColor: c, borderWidth: textColor === c ? 3 : 1, borderColor: "#EC4899" }]}
                  />
                ))}
                <TouchableOpacity onPress={() => setBold((b) => !b)} style={[styles.chip, bold && styles.chipActive]}>
                  <Text style={styles.chipText}>B</Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={() => setItalic((i) => !i)} style={[styles.chip, italic && styles.chipActive]}>
                  <Text style={[styles.chipText, { fontStyle: "italic" }]}>I</Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={() => setFontSize((s) => (s >= 34 ? 18 : s + 4))} style={styles.chip}>
                  <Text style={styles.chipText}>A+</Text>
                </TouchableOpacity>
              </View>

              {/* Filters */}
              <Text style={styles.label}>Filters</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
                {FILTERS.map((f, idx) => (
                  <TouchableOpacity
                    key={f.key}
                    onPress={() => setFilterIdx(idx)}
                    style={[styles.chip, filterIdx === idx && styles.chipActive]}
                  >
                    <Text style={styles.chipText}>{f.label}</Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>

              {/* Stickers */}
              <Text style={styles.label}>Stickers</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
                {QUICK_STICKERS.map((st) => (
                  <TouchableOpacity
                    key={st}
                    onPress={() => toggleSticker(st)}
                    style={[styles.chip, stickers.includes(st) && styles.chipActive]}
                  >
                    <Text style={styles.chipText}>{st}</Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>

              {/* Music & Location */}
              <TextInput
                value={musicTitle}
                onChangeText={setMusicTitle}
                placeholder="🎵 Music title (optional)"
                placeholderTextColor="#94A3B8"
                style={[styles.input, { marginTop: 12 }]}
              />
              <TextInput
                value={location}
                onChangeText={setLocation}
                placeholder="📍 Location sticker (optional)"
                placeholderTextColor="#94A3B8"
                style={styles.input}
              />
            </View>
          </ScrollView>
        )}

        {/* STEP 3: Publishing & Privacy */}
        {step === "publish" && (
          <ScrollView contentContainerStyle={{ padding: 18 }}>
            <Text style={styles.label}>Caption</Text>
            <TextInput
              value={caption}
              onChangeText={setCaption}
              placeholder="Write a caption for your story..."
              placeholderTextColor="#94A3B8"
              style={styles.input}
            />

            <Text style={styles.label}>Who can view this Story?</Text>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 18 }}>
              {AUDIENCES.map((a) => (
                <TouchableOpacity
                  key={a.key}
                  onPress={() => setAudience(a.key)}
                  style={[styles.chip, audience === a.key && styles.chipActive]}
                >
                  <Text style={styles.chipText}>{a.label}</Text>
                </TouchableOpacity>
              ))}
            </View>

            <View style={styles.switchRow}>
              <Text style={{ color: "#fff", fontWeight: "700" }}>Save to Story Archive</Text>
              <Switch value={saveToArchive} onValueChange={setSaveToArchive} thumbColor="#EC4899" />
            </View>

            {!!errorMsg && <Text style={{ color: "#F87171", marginBottom: 10, fontWeight: "600" }}>{errorMsg}</Text>}

            <TouchableOpacity onPress={publishStory} disabled={uploading} style={styles.publishBtn}>
              {uploading ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text style={{ color: "#fff", fontWeight: "900", fontSize: 16 }}>
                  {errorMsg ? "Retry Publish" : "Share to Story"}
                </Text>
              )}
            </TouchableOpacity>
          </ScrollView>
        )}
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#09090B" },
  header: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingTop: Platform.OS === "android" ? 42 : 52, paddingHorizontal: 16, paddingBottom: 12, borderBottomWidth: 1, borderBottomColor: "rgba(255,255,255,0.08)" },
  headerTitle: { color: "#fff", fontSize: 17, fontWeight: "800" },
  nextBtn: { backgroundColor: "#EC4899", paddingHorizontal: 16, paddingVertical: 7, borderRadius: 16 },
  chooseGrid: { flexDirection: "row", flexWrap: "wrap", gap: 12, padding: 18, marginTop: 12 },
  modeCard: { width: "48%", paddingVertical: 30, borderRadius: 18, backgroundColor: "#18181B", borderWidth: 1, borderColor: "rgba(255,255,255,0.1)", alignItems: "center", gap: 10 },
  modeTitle: { color: "#fff", fontWeight: "800", fontSize: 14 },
  previewBox: { height: 340, margin: 14, borderRadius: 18, overflow: "hidden", alignItems: "center", justifyContent: "center" },
  collagePreview: { ...StyleSheet.absoluteFillObject, flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", alignContent: "space-between", padding: 4 },
  controlsPad: { paddingHorizontal: 16 },
  input: { backgroundColor: "#18181B", color: "#fff", borderRadius: 12, paddingHorizontal: 14, paddingVertical: 11, borderWidth: 1, borderColor: "rgba(255,255,255,0.12)", marginBottom: 12 },
  label: { color: "#94A3B8", fontSize: 12, fontWeight: "700", marginTop: 8, marginBottom: 8, textTransform: "uppercase" },
  colorDot: { width: 30, height: 30, borderRadius: 15 },
  chip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 16, backgroundColor: "#18181B", borderWidth: 1, borderColor: "rgba(255,255,255,0.14)" },
  chipActive: { backgroundColor: "#EC4899", borderColor: "#EC4899" },
  chipText: { color: "#fff", fontWeight: "700", fontSize: 12 },
  switchRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingVertical: 14, borderTopWidth: 1, borderBottomWidth: 1, borderColor: "rgba(255,255,255,0.08)", marginBottom: 20 },
  publishBtn: { backgroundColor: "#EC4899", paddingVertical: 15, borderRadius: 16, alignItems: "center" },
});
