import React, { useEffect, useState } from "react";
import { Alert, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";
import DocumentPicker from "react-native-document-picker";
import { useAppTheme } from "../../App";
import { api } from "../services/api";

export const UploadScreen: React.FC = () => {
  const { theme } = useAppTheme();
  const [file, setFile] = useState<any>(null);
  const [caption, setCaption] = useState("");
  const [hashtags, setHashtags] = useState("");
  const [tracks, setTracks] = useState<any[]>([]);
  const [selectedMusic, setSelectedMusic] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    api.getMusicTracks().then((r) => setTracks(r.data.results || r.data || [])).catch(() => {});
  }, []);

  const pickVideo = async () => {
    try {
      const res = await DocumentPicker.pickSingle({ type: [DocumentPicker.types.video] });
      setFile(res);
    } catch {}
  };

  const handleUpload = async () => {
    if (!file) return Alert.alert("Missing Video", "Please select a video file first.");
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append("video_file", { uri: file.uri, type: file.type || "video/mp4", name: file.name || "reel.mp4" } as any);
      fd.append("caption", caption);
      if (selectedMusic) fd.append("music_id", selectedMusic);
      hashtags
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean)
        .forEach((t) => fd.append("hashtags", t));

      const res = await api.uploadVideo(fd);
      const mod = res.data.moderation;
      Alert.alert(
        "Upload Processed",
        `Moderation Status: ${mod.status.toUpperCase()} (Risk Score: ${mod.risk_score})`
      );
      setFile(null);
      setCaption("");
      setHashtags("");
    } catch (e: any) {
      Alert.alert("Upload Failed", e.response?.data?.detail || "Could not upload video");
    } finally {
      setUploading(false);
    }
  };

  return (
    <ScrollView style={[styles.container, { backgroundColor: theme.bg }]}>
      <Text style={[styles.header, { color: theme.text }]}>Create & Upload Reel</Text>

      <TouchableOpacity onPress={pickVideo} style={[styles.picker, { backgroundColor: theme.card, borderColor: theme.primary }]}>
        <Text style={{ color: theme.text, fontWeight: "700" }}>
          {file ? `Selected: ${file.name}` : "📹 Pick Video (MP4/MOV, Max 100MB)"}
        </Text>
      </TouchableOpacity>

      <TextInput
        value={caption}
        onChangeText={setCaption}
        placeholder="Write a caption..."
        placeholderTextColor={theme.subtext}
        multiline
        style={[styles.input, { backgroundColor: theme.card, color: theme.text, borderColor: theme.border, minHeight: 80 }]}
      />

      <TextInput
        value={hashtags}
        onChangeText={setHashtags}
        placeholder="Hashtags (comma separated: dance, comedy, india)"
        placeholderTextColor={theme.subtext}
        style={[styles.input, { backgroundColor: theme.card, color: theme.text, borderColor: theme.border }]}
      />

      <Text style={[styles.subTitle, { color: theme.text }]}>Add Music Track</Text>
      {tracks.map((t) => (
        <TouchableOpacity
          key={t.id}
          onPress={() => setSelectedMusic(selectedMusic === t.id ? null : t.id)}
          style={[
            styles.trackRow,
            { backgroundColor: theme.card, borderColor: selectedMusic === t.id ? theme.primary : theme.border },
          ]}
        >
          <Text style={{ color: theme.text }}>♪ {t.title} — {t.artist}</Text>
        </TouchableOpacity>
      ))}

      <TouchableOpacity onPress={handleUpload} disabled={uploading} style={[styles.uploadBtn, { backgroundColor: theme.primary }]}>
        <Text style={{ color: "#fff", fontWeight: "800", fontSize: 16 }}>
          {uploading ? "Processing & AI Moderating..." : "Publish Video"}
        </Text>
      </TouchableOpacity>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, padding: 16 },
  header: { fontSize: 22, fontWeight: "800", marginBottom: 14 },
  picker: { borderWidth: 2, borderStyle: "dashed", borderRadius: 14, padding: 24, alignItems: "center", marginBottom: 14 },
  input: { borderWidth: 1, borderRadius: 10, padding: 12, marginBottom: 12 },
  subTitle: { fontSize: 15, fontWeight: "700", marginBottom: 8 },
  trackRow: { borderWidth: 1, borderRadius: 10, padding: 12, marginBottom: 8 },
  uploadBtn: { padding: 16, borderRadius: 12, alignItems: "center", marginTop: 12 },
});
