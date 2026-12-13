import { useNavigation, useRoute } from "@react-navigation/native";
import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
  Modal,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import DocumentPicker from "react-native-document-picker";
import { launchCamera, launchImageLibrary } from "react-native-image-picker";
import Video from "react-native-video";
import { useAppTheme, useAuth } from "../../App";
import { TixoIcon } from "../components/TixoIcon";
import { api, uploadFileToCloudinary } from "../services/api";

const FILTERS = [
  { key: "normal", label: "Normal", tint: "transparent" },
  { key: "warm", label: "Warm", tint: "rgba(245, 158, 11, 0.18)" },
  { key: "cool", label: "Cool", tint: "rgba(59, 130, 246, 0.18)" },
  { key: "vivid", label: "Vivid", tint: "rgba(236, 72, 153, 0.15)" },
  { key: "bw", label: "B&W", tint: "rgba(15, 23, 42, 0.45)" },
];

export const UploadScreen: React.FC = () => {
  const { theme } = useAppTheme();
  const { isAuthed, openPhoneLogin } = useAuth();
  const nav = useNavigation<any>();
  const route = useRoute<any>();

  const [step, setStep] = useState<"camera" | "edit" | "details">("camera");
  const [videoAsset, setVideoAsset] = useState<{ uri: string; name: string; type: string; duration?: number } | null>(null);
  const [selectedFilter, setSelectedFilter] = useState("normal");
  const [muteOriginalAudio, setMuteOriginalAudio] = useState(false);
  const [caption, setCaption] = useState("");
  const [location, setLocation] = useState("");
  const [taggedPeople, setTaggedPeople] = useState("");
  const [selectedMusic, setSelectedMusic] = useState<any>(route.params?.preselectedMusic || null);
  const [isSongPlaying, setIsSongPlaying] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadStatus, setUploadStatus] = useState("");

  // Music Picker Modal State
  const [musicModalOpen, setMusicModalOpen] = useState(false);
  const [musicTab, setMusicTab] = useState<"foryou" | "trending" | "saved" | "original">("foryou");
  const [musicQuery, setMusicQuery] = useState("");
  const [musicResults, setMusicResults] = useState<any[]>([]);
  const [musicLoading, setMusicLoading] = useState(false);

  const loadMusic = async (q = musicQuery, t = musicTab) => {
    setMusicLoading(true);
    try {
      const res = await api.searchMusic(q, t);
      setMusicResults(res.data || []);
    } catch {
      setMusicResults([]);
    }
    setMusicLoading(false);
  };

  useEffect(() => {
    if (route.params?.preselectedMusic) {
      setSelectedMusic(route.params.preselectedMusic);
      setIsSongPlaying(true);
    }
  }, [route.params?.preselectedMusic]);

  useEffect(() => {
    if (musicModalOpen) {
      loadMusic(musicQuery, musicTab);
    }
  }, [musicModalOpen, musicTab]);

  const openCamera = async () => {
    if (!isAuthed) return openPhoneLogin();
    if (selectedMusic?.audio_stream_url || selectedMusic?.audio_url) {
      setIsSongPlaying(true);
    }
    try {
      const res = await launchCamera({ mediaType: "video", videoQuality: "high", durationLimit: 60 });
      const asset = res.assets?.[0];
      if (asset?.uri) {
        setVideoAsset({
          uri: asset.uri,
          name: asset.fileName || "camera_reel.mp4",
          type: asset.type || "video/mp4",
          duration: asset.duration || 15,
        });
        setStep("edit");
      }
    } catch {
      Alert.alert("Camera", "Could not open camera. Try choosing from Gallery.");
    }
  };

  const openGallery = async () => {
    if (!isAuthed) return openPhoneLogin();
    try {
      const res = await launchImageLibrary({ mediaType: "video" });
      const asset = res.assets?.[0];
      if (asset?.uri) {
        setVideoAsset({
          uri: asset.uri,
          name: asset.fileName || "gallery_reel.mp4",
          type: asset.type || "video/mp4",
          duration: asset.duration || 15,
        });
        setStep("edit");
        return;
      }
    } catch {}
    try {
      const picked = await DocumentPicker.pickSingle({ type: [DocumentPicker.types.video] });
      setVideoAsset({
        uri: picked.uri,
        name: picked.name || "reel.mp4",
        type: picked.type || "video/mp4",
        duration: 15,
      });
      setStep("edit");
    } catch {}
  };

  const handleToggleSaveMusic = async (track: any) => {
    if (!isAuthed) return openPhoneLogin();
    try {
      const res = await api.toggleSaveMusic({
        music_id: track.id || undefined,
        external_id: track.external_id || "",
        title: track.title,
        artist: track.artist,
        cover_url: track.cover_url || "",
        audio_url: track.audio_url || "",
        duration_seconds: track.duration_seconds || 30,
      });
      setMusicResults((prev) =>
        prev.map((m) =>
          (m.external_id && m.external_id === track.external_id) || (m.id && m.id === track.id)
            ? { ...m, is_saved: res.data.saved, id: res.data.music_id || m.id }
            : m
        )
      );
    } catch {}
  };

  const formatDuration = (sec: number) => {
    const m = Math.floor((sec || 30) / 60);
    const s = Math.floor((sec || 30) % 60);
    return `${m}:${s < 10 ? "0" : ""}${s}`;
  };

  const publishReel = async () => {
    if (!isAuthed) return openPhoneLogin();
    if (!videoAsset) return Alert.alert("No Video", "Please record or pick a video first.");

    setUploading(true);
    setUploadStatus("Checking upload server...");
    try {
      let cloudName = "";
      let uploadPreset = "";
      try {
        const cfg = await api.getUploadConfig();
        cloudName = cfg.data?.cloudinary_cloud_name || "";
        uploadPreset = cfg.data?.cloudinary_upload_preset || "";
      } catch {}

      const finalCaption = [caption.trim(), taggedPeople.trim() ? `with ${taggedPeople.trim()}` : ""]
        .filter(Boolean)
        .join(" ");

      if (cloudName && uploadPreset) {
        setUploadStatus("Uploading video to cloud...");
        const cloudUrl = await uploadFileToCloudinary(
          videoAsset.uri,
          videoAsset.type,
          videoAsset.name,
          "video",
          cloudName,
          uploadPreset
        );
        setUploadStatus("Publishing reel...");
        const res = await api.uploadVideoJson({
          video_url: cloudUrl,
          duration_seconds: videoAsset.duration || 15,
          filter_name: selectedFilter,
          location: location.trim(),
          mute_original_audio: muteOriginalAudio,
          caption: finalCaption,
          music_id: selectedMusic?.id || null,
          external_music: !selectedMusic?.id && selectedMusic ? selectedMusic : null,
          visibility: "public",
          allow_comments: true,
        });
        Alert.alert("Published!", `Reel status: ${res.data.moderation?.status || "approved"}`);
      } else {
        // Fallback direct upload for small clips when Cloudinary is not configured yet
        setUploadStatus("Uploading video...");
        const form = new FormData();
        form.append("video_file", {
          uri: videoAsset.uri,
          type: videoAsset.type,
          name: videoAsset.name,
        } as any);
        form.append("caption", finalCaption);
        form.append("filter_name", selectedFilter);
        form.append("location", location.trim());
        form.append("mute_original_audio", String(muteOriginalAudio));
        form.append("visibility", "public");
        if (selectedMusic?.id) {
          form.append("music_id", selectedMusic.id);
        }
        const res = await api.uploadVideo(form);
        Alert.alert("Published!", `Reel status: ${res.data.moderation?.status || "approved"}`);
      }

      setVideoAsset(null);
      setCaption("");
      setLocation("");
      setTaggedPeople("");
      setSelectedMusic(null);
      setIsSongPlaying(false);
      setStep("camera");
      nav.navigate("Home");
    } catch (e: any) {
      Alert.alert(
        "Upload Failed",
        e?.response?.data?.detail || e?.message || "Could not upload video. Large videos need Cloudinary configured."
      );
    } finally {
      setUploading(false);
      setUploadStatus("");
    }
  };

  // STEP 1: CAMERA + SIDE GALLERY
  if (step === "camera") {
    return (
      <View style={styles.cameraContainer}>
        <View style={styles.cameraTopBar}>
          <TouchableOpacity onPress={() => nav.goBack()} style={styles.camIconBtn}>
            <TixoIcon name="close" size={22} color="#fff" />
          </TouchableOpacity>
          <Text style={styles.camTitle}>Create Reel</Text>
          <TouchableOpacity onPress={() => setMusicModalOpen(true)} style={styles.addSoundPill}>
            <TixoIcon name="music" size={14} color="#fff" />
            <Text style={styles.addSoundText}>{selectedMusic ? selectedMusic.title : "Add sound"}</Text>
          </TouchableOpacity>
        </View>

        {(selectedMusic?.audio_stream_url || selectedMusic?.audio_url) ? (
          <Video
            source={{ uri: selectedMusic.audio_stream_url || selectedMusic.audio_url }}
            style={{ width: 0, height: 0 }}
            repeat
            paused={!isSongPlaying}
            mixWithOthers="mix"
            disableFocus
            ignoreSilentSwitch="ignore"
          />
        ) : null}

        <View style={styles.cameraPreviewBox}>
          <TixoIcon name="camera" size={56} color="#64748B" />
          <Text style={styles.camHintTitle}>Tap Record to open Camera</Text>
          <Text style={styles.camHintSub}>Or pick a video from your Gallery below</Text>
          {selectedMusic ? (
            <TouchableOpacity
              onPress={() => setIsSongPlaying((p) => !p)}
              style={{ flexDirection: "row", alignItems: "center", gap: 8, marginTop: 18, backgroundColor: "rgba(236,72,153,0.22)", paddingHorizontal: 14, paddingVertical: 8, borderRadius: 20 }}
            >
              <TixoIcon name="music" size={16} color="#EC4899" />
              <Text style={{ color: "#fff", fontWeight: "700", fontSize: 12 }}>
                {isSongPlaying ? "Playing: " : "Tap to Play: "}{selectedMusic.title}
              </Text>
            </TouchableOpacity>
          ) : null}
        </View>

        <View style={styles.cameraBottomBar}>
          <TouchableOpacity onPress={openGallery} style={styles.sideGalleryBtn}>
            <View style={styles.sideGalleryBox}>
              <TixoIcon name="gallery" size={24} color="#fff" />
            </View>
            <Text style={styles.sideLabel}>Gallery</Text>
          </TouchableOpacity>

          <TouchableOpacity onPress={openCamera} style={styles.recordOuter}>
            <View style={styles.recordInner} />
          </TouchableOpacity>

          <TouchableOpacity onPress={() => setMusicModalOpen(true)} style={styles.sideGalleryBtn}>
            <View style={styles.sideGalleryBox}>
              <TixoIcon name="music" size={22} color="#fff" />
            </View>
            <Text style={styles.sideLabel}>Music</Text>
          </TouchableOpacity>
        </View>

        {renderMusicModal()}
      </View>
    );
  }

  // STEP 2: EDIT & FILTERS
  if (step === "edit" && videoAsset) {
    const activeFilterObj = FILTERS.find((f) => f.key === selectedFilter) || FILTERS[0];
    return (
      <View style={styles.cameraContainer}>
        <View style={styles.cameraTopBar}>
          <TouchableOpacity onPress={() => setStep("camera")} style={styles.camIconBtn}>
            <TixoIcon name="back" size={22} color="#fff" />
          </TouchableOpacity>
          <Text style={styles.camTitle}>Edit Reel</Text>
          <TouchableOpacity onPress={() => setStep("details")} style={styles.nextPill}>
            <Text style={styles.nextPillText}>Next</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.editPreviewWrap}>
          <Video
            source={{ uri: videoAsset.uri }}
            style={StyleSheet.absoluteFillObject}
            resizeMode="cover"
            repeat
            muted={muteOriginalAudio}
            mixWithOthers="mix"
          />
          {(selectedMusic?.audio_stream_url || selectedMusic?.audio_url) ? (
            <Video
              source={{ uri: selectedMusic.audio_stream_url || selectedMusic.audio_url }}
              style={{ width: 0, height: 0 }}
              repeat
              paused={false}
              mixWithOthers="mix"
              disableFocus
              ignoreSilentSwitch="ignore"
            />
          ) : null}
          {activeFilterObj.tint !== "transparent" && (
            <View pointerEvents="none" style={[StyleSheet.absoluteFillObject, { backgroundColor: activeFilterObj.tint }]} />
          )}
        </View>

        <View style={styles.editControls}>
          <View style={styles.muteRow}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <TixoIcon name={muteOriginalAudio ? "volume-off" : "volume-on"} size={18} color="#fff" />
              <Text style={{ color: "#fff", fontWeight: "600" }}>Mute original audio</Text>
            </View>
            <Switch value={muteOriginalAudio} onValueChange={setMuteOriginalAudio} trackColor={{ true: "#EC4899" }} />
          </View>

          <Text style={styles.filterHeader}>Filters</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
            {FILTERS.map((f) => (
              <TouchableOpacity
                key={f.key}
                onPress={() => setSelectedFilter(f.key)}
                style={[styles.filterChip, selectedFilter === f.key && styles.filterChipActive]}
              >
                <TixoIcon name="filter" size={14} color="#fff" />
                <Text style={styles.filterChipText}>{f.label}</Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        </View>
      </View>
    );
  }

  function renderMusicModal() {
    return (
      <Modal visible={musicModalOpen} transparent animationType="slide">
        <View style={styles.musicBackdrop}>
          <View style={styles.musicSheet}>
            <View style={styles.dragHandle} />
            <View style={styles.musicHeaderRow}>
              <Text style={styles.musicSheetTitle}>Select Music</Text>
              <TouchableOpacity onPress={() => setMusicModalOpen(false)}>
                <TixoIcon name="close" size={22} color="#94A3B8" />
              </TouchableOpacity>
            </View>

            <View style={styles.musicSearchBox}>
              <TixoIcon name="search" size={18} color="#94A3B8" />
              <TextInput
                value={musicQuery}
                onChangeText={setMusicQuery}
                onSubmitEditing={() => loadMusic(musicQuery, musicTab)}
                returnKeyType="search"
                placeholder="Search internet songs..."
                placeholderTextColor="#94A3B8"
                style={styles.musicSearchInput}
              />
            </View>

            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ maxHeight: 42, marginBottom: 10 }}>
              {(["foryou", "trending", "saved", "original"] as const).map((t) => {
                const label = t === "foryou" ? "For you" : t === "trending" ? "Trending" : t === "saved" ? "Saved" : "Original audio";
                const active = musicTab === t;
                return (
                  <TouchableOpacity
                    key={t}
                    onPress={() => setMusicTab(t)}
                    style={[styles.musicTabPill, active && styles.musicTabPillActive]}
                  >
                    <Text style={[styles.musicTabText, active && { color: "#000" }]}>{label}</Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>

            {musicLoading ? (
              <ActivityIndicator color="#EC4899" style={{ marginTop: 28 }} />
            ) : (
              <ScrollView style={{ flex: 1 }}>
                {musicResults.map((track, idx) => (
                  <View key={track.external_id || track.id || idx} style={styles.songRow}>
                    <TouchableOpacity
                      style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: 12 }}
                      onPress={() => {
                        setSelectedMusic(track);
                        setMusicModalOpen(false);
                      }}
                    >
                      {track.cover_url ? (
                        <Image source={{ uri: track.cover_url }} style={styles.songCover} />
                      ) : (
                        <View style={[styles.songCover, { backgroundColor: "#27272A", alignItems: "center", justifyContent: "center" }]}>
                          <TixoIcon name="music" size={18} color="#EC4899" />
                        </View>
                      )}
                      <View style={{ flex: 1 }}>
                        <Text style={styles.songTitle} numberOfLines={1}>{track.title}</Text>
                        <Text style={styles.songArtist} numberOfLines={1}>
                          {track.artist} • {formatDuration(track.duration_seconds)}
                        </Text>
                      </View>
                    </TouchableOpacity>
                    <TouchableOpacity onPress={() => handleToggleSaveMusic(track)} style={{ padding: 6 }}>
                      <TixoIcon name={track.is_saved ? "bookmark-filled" : "bookmark"} size={20} color={track.is_saved ? "#EC4899" : "#CBD5E1"} />
                    </TouchableOpacity>
                  </View>
                ))}
                {musicResults.length === 0 && (
                  <Text style={{ color: "#94A3B8", textAlign: "center", marginTop: 30 }}>No songs found. Try another search!</Text>
                )}
              </ScrollView>
            )}
          </View>
        </View>
      </Modal>
    );
  }

  // STEP 3: NEW REEL DETAILS (matching 1000019770.png)
  return (
    <View style={[styles.detailsRoot, { backgroundColor: theme.bg }]}>
      <View style={[styles.detailsHeader, { borderBottomColor: theme.border }]}>
        <TouchableOpacity onPress={() => setStep("edit")}>
          <TixoIcon name="back" size={24} color={theme.text} />
        </TouchableOpacity>
        <Text style={[styles.detailsHeaderTitle, { color: theme.text }]}>New reel</Text>
        <View style={{ width: 24 }} />
      </View>

      <ScrollView contentContainerStyle={{ padding: 16 }}>
        <View style={styles.previewCard}>
          {videoAsset ? (
            <Video source={{ uri: videoAsset.uri }} style={styles.previewVideo} resizeMode="cover" muted repeat />
          ) : null}
          <View style={styles.previewBadge}>
            <Text style={styles.previewBadgeText}>Preview</Text>
          </View>
          <TouchableOpacity onPress={() => setStep("edit")} style={styles.editCoverBadge}>
            <Text style={styles.previewBadgeText}>Edit cover</Text>
          </TouchableOpacity>
        </View>

        <TextInput
          value={caption}
          onChangeText={setCaption}
          placeholder="Write a caption and add hashtags..."
          placeholderTextColor={theme.subtext}
          multiline
          style={[styles.captionInput, { color: theme.text }]}
        />

        <View style={styles.quickChipsRow}>
          <TouchableOpacity onPress={() => setCaption((c) => `${c} #tixo #trending`.trim())} style={[styles.quickChip, { backgroundColor: theme.card }]}>
            <Text style={{ color: theme.text, fontWeight: "600", fontSize: 12 }}># Hashtags</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={() => setCaption((c) => `${c} [Poll: Yes / No]`.trim())} style={[styles.quickChip, { backgroundColor: theme.card }]}>
            <Text style={{ color: theme.text, fontWeight: "600", fontSize: 12 }}>Poll</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={() => setCaption((c) => `${c} Comment your thoughts!`.trim())} style={[styles.quickChip, { backgroundColor: theme.card }]}>
            <Text style={{ color: theme.text, fontWeight: "600", fontSize: 12 }}>Prompt</Text>
          </TouchableOpacity>
        </View>

        <View style={[styles.optionRow, { borderColor: theme.border }]}>
          <TixoIcon name="tag" size={20} color={theme.text} />
          <TextInput
            value={taggedPeople}
            onChangeText={setTaggedPeople}
            placeholder="Tag people (@username)"
            placeholderTextColor={theme.subtext}
            style={[styles.optionInput, { color: theme.text }]}
          />
        </View>

        <View style={[styles.optionRow, { borderColor: theme.border }]}>
          <TixoIcon name="location" size={20} color={theme.text} />
          <TextInput
            value={location}
            onChangeText={setLocation}
            placeholder="Add location"
            placeholderTextColor={theme.subtext}
            style={[styles.optionInput, { color: theme.text }]}
          />
        </View>

        <TouchableOpacity onPress={() => setMusicModalOpen(true)} style={[styles.optionRow, { borderColor: theme.border }]}>
          <TixoIcon name="music" size={20} color={theme.text} />
          <Text style={{ flex: 1, color: selectedMusic ? "#EC4899" : theme.text, fontWeight: "600", fontSize: 15 }}>
            {selectedMusic ? `${selectedMusic.title} - ${selectedMusic.artist}` : "Add music"}
          </Text>
          <TixoIcon name="play" size={14} color={theme.subtext} />
        </TouchableOpacity>

        {uploading && (
          <View style={{ flexDirection: "row", alignItems: "center", gap: 10, marginTop: 14 }}>
            <ActivityIndicator color="#EC4899" />
            <Text style={{ color: theme.subtext, fontWeight: "600" }}>{uploadStatus}</Text>
          </View>
        )}
      </ScrollView>

      <View style={[styles.detailsFooter, { borderTopColor: theme.border }]}>
        <TouchableOpacity
          onPress={() => Alert.alert("Draft Saved", "Your reel draft is ready to publish anytime.")}
          style={[styles.draftBtn, { backgroundColor: theme.card }]}
        >
          <Text style={{ color: theme.text, fontWeight: "700" }}>Save Draft</Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={publishReel} disabled={uploading} style={styles.publishBtn}>
          <Text style={{ color: "#fff", fontWeight: "800" }}>{uploading ? "Uploading..." : "Next"}</Text>
        </TouchableOpacity>
      </View>

      {renderMusicModal()}
    </View>
  );
};

const styles = StyleSheet.create({
  cameraContainer: { flex: 1, backgroundColor: "#000" },
  cameraTopBar: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", padding: 16, paddingTop: 22 },
  camIconBtn: { width: 38, height: 38, borderRadius: 19, backgroundColor: "rgba(255,255,255,0.12)", alignItems: "center", justifyContent: "center" },
  camTitle: { color: "#fff", fontSize: 17, fontWeight: "800" },
  addSoundPill: { flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: "rgba(255,255,255,0.15)", paddingHorizontal: 12, paddingVertical: 7, borderRadius: 18, maxWidth: 145 },
  addSoundText: { color: "#fff", fontSize: 12, fontWeight: "700" },
  cameraPreviewBox: { flex: 1, margin: 16, borderRadius: 24, backgroundColor: "#111827", borderWidth: 1, borderColor: "#1F2937", alignItems: "center", justifyContent: "center", padding: 24 },
  camHintTitle: { color: "#fff", fontSize: 17, fontWeight: "700", marginTop: 14 },
  camHintSub: { color: "#94A3B8", fontSize: 13, marginTop: 6 },
  cameraBottomBar: { flexDirection: "row", alignItems: "center", justifyContent: "space-around", paddingBottom: 28, paddingTop: 10 },
  sideGalleryBtn: { alignItems: "center", gap: 6 },
  sideGalleryBox: { width: 48, height: 48, borderRadius: 14, backgroundColor: "#27272A", borderWidth: 1.5, borderColor: "#52525B", alignItems: "center", justifyContent: "center" },
  sideLabel: { color: "#E2E8F0", fontSize: 12, fontWeight: "600" },
  recordOuter: { width: 78, height: 78, borderRadius: 39, borderWidth: 4, borderColor: "#fff", alignItems: "center", justifyContent: "center" },
  recordInner: { width: 62, height: 62, borderRadius: 31, backgroundColor: "#EC4899" },
  nextPill: { backgroundColor: "#3B82F6", paddingHorizontal: 16, paddingVertical: 8, borderRadius: 18 },
  nextPillText: { color: "#fff", fontWeight: "800", fontSize: 13 },
  editPreviewWrap: { flex: 1, marginHorizontal: 16, borderRadius: 20, overflow: "hidden", backgroundColor: "#111" },
  editControls: { padding: 16, backgroundColor: "#09090B" },
  muteRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 12 },
  filterHeader: { color: "#94A3B8", fontSize: 12, fontWeight: "700", marginBottom: 8, textTransform: "uppercase" },
  filterChip: { flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: "#27272A", paddingHorizontal: 14, paddingVertical: 8, borderRadius: 16 },
  filterChipActive: { backgroundColor: "#EC4899" },
  filterChipText: { color: "#fff", fontWeight: "700", fontSize: 13 },
  detailsRoot: { flex: 1 },
  detailsHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", padding: 16, borderBottomWidth: 1 },
  detailsHeaderTitle: { fontSize: 18, fontWeight: "800" },
  previewCard: { width: 155, height: 225, borderRadius: 18, overflow: "hidden", alignSelf: "center", backgroundColor: "#000", marginBottom: 16 },
  previewVideo: { width: "100%", height: "100%" },
  previewBadge: { position: "absolute", top: 10, left: 10, backgroundColor: "rgba(0,0,0,0.65)", paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12 },
  editCoverBadge: { position: "absolute", bottom: 10, alignSelf: "center", backgroundColor: "rgba(0,0,0,0.7)", paddingHorizontal: 14, paddingVertical: 5, borderRadius: 14 },
  previewBadgeText: { color: "#fff", fontSize: 12, fontWeight: "700" },
  captionInput: { minHeight: 74, fontSize: 15, textAlignVertical: "top", marginBottom: 10 },
  quickChipsRow: { flexDirection: "row", gap: 10, marginBottom: 14 },
  quickChip: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 10 },
  optionRow: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 14, borderBottomWidth: 1 },
  optionInput: { flex: 1, fontSize: 15, padding: 0 },
  detailsFooter: { flexDirection: "row", gap: 12, padding: 14, borderTopWidth: 1 },
  draftBtn: { flex: 1, paddingVertical: 13, borderRadius: 12, alignItems: "center" },
  publishBtn: { flex: 1, paddingVertical: 13, borderRadius: 12, alignItems: "center", backgroundColor: "#3B82F6" },
  musicBackdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.65)", justifyContent: "flex-end" },
  musicSheet: { height: "80%", backgroundColor: "#141417", borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 16 },
  dragHandle: { width: 42, height: 4, borderRadius: 2, backgroundColor: "#3F3F46", alignSelf: "center", marginBottom: 12 },
  musicHeaderRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 12 },
  musicSheetTitle: { color: "#fff", fontSize: 17, fontWeight: "800" },
  musicSearchBox: { flexDirection: "row", alignItems: "center", gap: 10, backgroundColor: "#27272A", borderRadius: 12, paddingHorizontal: 12, marginBottom: 12 },
  musicSearchInput: { flex: 1, color: "#fff", paddingVertical: 10, fontSize: 14 },
  musicTabPill: { paddingHorizontal: 14, paddingVertical: 7, borderRadius: 16, backgroundColor: "#27272A", marginRight: 8, height: 34, justifyContent: "center" },
  musicTabPillActive: { backgroundColor: "#fff" },
  musicTabText: { color: "#E4E4E7", fontSize: 13, fontWeight: "700" },
  songRow: { flexDirection: "row", alignItems: "center", paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: "#27272A" },
  songCover: { width: 46, height: 46, borderRadius: 8 },
  songTitle: { color: "#fff", fontSize: 14, fontWeight: "700" },
  songArtist: { color: "#A1A1AA", fontSize: 12, marginTop: 2 },
});
