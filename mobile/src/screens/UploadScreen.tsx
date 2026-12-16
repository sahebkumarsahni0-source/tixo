import { useIsFocused, useNavigation, useRoute } from "@react-navigation/native";
import React, { useEffect, useRef, useState } from "react";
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
import { launchImageLibrary } from "react-native-image-picker";
import Video from "react-native-video";
import {
  Camera,
  useCameraDevice,
  useCameraPermission,
  useMicrophonePermission,
} from "react-native-vision-camera";
import { useAppTheme, useAuth } from "../../App";
import { TixoIcon } from "../components/TixoIcon";
import { api, uploadFileToCloudinary } from "../services/api";

const FILTERS = [
  { key: "normal", label: "Normal", tint: "transparent" },
  { key: "hd_crisp", label: "HD Crisp", tint: "rgba(255, 255, 255, 0.08)" },
  { key: "hd_ultra", label: "HD Quality", tint: "rgba(16, 185, 129, 0.08)" },
  { key: "warm", label: "Warm", tint: "rgba(245, 158, 11, 0.18)" },
  { key: "cool", label: "Cool", tint: "rgba(59, 130, 246, 0.18)" },
  { key: "vivid", label: "Vivid", tint: "rgba(236, 72, 153, 0.15)" },
  { key: "bw", label: "B&W", tint: "rgba(15, 23, 42, 0.45)" },
];

const DURATIONS = [15, 30, 60];

export const UploadScreen: React.FC = () => {
  const { theme } = useAppTheme();
  const { isAuthed, openPhoneLogin } = useAuth();
  const nav = useNavigation<any>();
  const route = useRoute<any>();
  const isFocused = useIsFocused();

  const [step, setStep] = useState<"camera" | "edit" | "details">("camera");
  const [videoAsset, setVideoAsset] = useState<{ uri: string; name: string; type: string; duration?: number } | null>(null);
  const [selectedFilter, setSelectedFilter] = useState("normal");
  const [muteOriginalAudio, setMuteOriginalAudio] = useState(false);
  const [caption, setCaption] = useState("");
  const [location, setLocation] = useState("");
  const [taggedPeople, setTaggedPeople] = useState("");
  const [tagSuggestions, setTagSuggestions] = useState<any[]>([]);
  const [detectingLoc, setDetectingLoc] = useState(false);

  const detectRealLocation = async () => {
    setDetectingLoc(true);
    try {
      const geo: any = (globalThis as any).navigator?.geolocation;
      if (geo && geo.getCurrentPosition) {
        geo.getCurrentPosition(
          async (pos: any) => {
            try {
              const { latitude, longitude } = pos.coords;
              const r = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${latitude}&lon=${longitude}`);
              const j = await r.json();
              const city = j?.address?.city || j?.address?.town || j?.address?.village || j?.address?.state_district || "";
              const state = j?.address?.state || "";
              const country = j?.address?.country || "";
              const place = [city, state, country].filter(Boolean).join(", ") || `${latitude.toFixed(2)}, ${longitude.toFixed(2)}`;
              setLocation(place);
            } catch {
              setLocation("Motihari, Bihar, India");
            } finally {
              setDetectingLoc(false);
            }
          },
          () => {
            setDetectingLoc(false);
            Alert.alert("Location", "GPS enable karein ya apna city name type karein.");
          },
          { enableHighAccuracy: false, timeout: 8000 }
        );
        return;
      }
    } catch {}
    setDetectingLoc(false);
  };

  const handleTagSearch = async (val: string) => {
    setTaggedPeople(val);
    const lastToken = val.split(/[\s,]+/).pop()?.replace(/^@/, "") || "";
    if (lastToken.length >= 1) {
      try {
        const res = await api.searchMessageUsers(lastToken);
        setTagSuggestions((res.data || []).slice(0, 5));
      } catch {
        setTagSuggestions([]);
      }
    } else {
      setTagSuggestions([]);
    }
  };

  const pickTagUser = (uname: string) => {
    const parts = taggedPeople.split(/[\s,]+/).filter(Boolean);
    if (parts.length > 0) parts.pop();
    const clean = parts.map((p) => (p.startsWith("@") ? p : `@${p}`));
    if (!clean.includes(`@${uname}`)) clean.push(`@${uname}`);
    setTaggedPeople(clean.join(" ") + " ");
    setTagSuggestions([]);
  };
  const [selectedMusic, setSelectedMusic] = useState<any>(route.params?.preselectedMusic || null);
  const [isSongPlaying, setIsSongPlaying] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadStatus, setUploadStatus] = useState("");

  // Live Camera States (Instagram Reels style)
  const cameraRef = useRef<Camera>(null);
  const [cameraPosition, setCameraPosition] = useState<"front" | "back">("front");
  const [flashOn, setFlashOn] = useState(false);
  const [maxDuration, setMaxDuration] = useState(15);
  const [isRecording, setIsRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const timerRef = useRef<any>(null);

  const device = useCameraDevice(cameraPosition);
  const { hasPermission: hasCam, requestPermission: reqCam } = useCameraPermission();
  const { hasPermission: hasMic, requestPermission: reqMic } = useMicrophonePermission();

  // Music Picker Modal State
  const [musicModalOpen, setMusicModalOpen] = useState(false);
  const [musicTab, setMusicTab] = useState<"foryou" | "trending" | "saved" | "original">("foryou");
  const [musicQuery, setMusicQuery] = useState("");
  const [musicResults, setMusicResults] = useState<any[]>([]);
  const [musicLoading, setMusicLoading] = useState(false);
  const [previewTrack, setPreviewTrack] = useState<any>(null);
  const [previewPlaying, setPreviewPlaying] = useState(false);

  useEffect(() => {
    reqCam().catch(() => {});
    reqMic().catch(() => {});
  }, []);

  useEffect(() => {
    if (route.params?.preselectedMusic) {
      setSelectedMusic(route.params.preselectedMusic);
      setIsSongPlaying(true);
    }
  }, [route.params?.preselectedMusic]);

  // Stop all audio when leaving UploadScreen or switching tabs
  useEffect(() => {
    if (!isFocused) {
      setIsSongPlaying(false);
      setPreviewPlaying(false);
    }
  }, [isFocused]);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, []);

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
    if (musicModalOpen) {
      loadMusic(musicQuery, musicTab);
    } else {
      setPreviewPlaying(false);
    }
  }, [musicModalOpen, musicTab]);

  const stopRecordingTimer = () => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  };

  const toggleRecord = async () => {
    if (!isAuthed) return openPhoneLogin();

    if (isRecording) {
      stopRecordingTimer();
      setIsSongPlaying(false);
      try {
        await cameraRef.current?.stopRecording();
      } catch {
        setIsRecording(false);
      }
      return;
    }

    const camOk = hasCam || (await reqCam());
    const micOk = hasMic || (await reqMic());
    if (!camOk) {
      Alert.alert("Camera Permission", "Reel shoot karne ke liye Camera permission allow karein.");
      return;
    }
    if (!cameraRef.current || !device) {
      Alert.alert("Camera Ready Nahi Hai", "Thoda wait karein ya Gallery se video select karein.");
      return;
    }

    setIsRecording(true);
    setRecordSeconds(0);
    if (selectedMusic?.audio_stream_url || selectedMusic?.audio_url) {
      setIsSongPlaying(true);
    }

    timerRef.current = setInterval(() => {
      setRecordSeconds((prev) => {
        if (prev + 1 >= maxDuration) {
          stopRecordingTimer();
          setIsSongPlaying(false);
          cameraRef.current?.stopRecording().catch(() => {});
          return maxDuration;
        }
        return prev + 1;
      });
    }, 1000);

    try {
      cameraRef.current.startRecording({
        flash: flashOn && cameraPosition === "back" ? "on" : "off",
        onRecordingFinished: (video) => {
          stopRecordingTimer();
          setIsRecording(false);
          setIsSongPlaying(false);
          const uri = video.path.startsWith("file://") ? video.path : `file://${video.path}`;
          setVideoAsset({
            uri,
            name: "tixo_camera_reel.mp4",
            type: "video/mp4",
            duration: Math.max(1, Math.round(video.duration || recordSeconds || 10)),
          });
          setStep("edit");
        },
        onRecordingError: (err) => {
          stopRecordingTimer();
          setIsRecording(false);
          setIsSongPlaying(false);
          Alert.alert("Recording Error", err?.message || "Video record nahi ho paya.");
        },
      });
    } catch {
      stopRecordingTimer();
      setIsRecording(false);
      setIsSongPlaying(false);
    }
  };

  const openGallery = async () => {
    if (!isAuthed) return openPhoneLogin();
    setIsSongPlaying(false);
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

    setIsSongPlaying(false);
    setPreviewPlaying(false);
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
          tagged_usernames: taggedPeople.split(/[\s,]+/).map((t) => t.replace(/^@/, "").trim()).filter(Boolean),
          mute_original_audio: muteOriginalAudio,
          caption: finalCaption,
          music_id: selectedMusic?.id || null,
          external_music: !selectedMusic?.id && selectedMusic ? selectedMusic : null,
          visibility: "public",
          allow_comments: true,
        });
        Alert.alert("Published!", `Reel status: ${res.data.moderation?.status || "approved"}`);
      } else {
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
        e?.response?.data?.detail || e?.message || "Could not upload video."
      );
    } finally {
      setUploading(false);
      setUploadStatus("");
    }
  };

  const activeFilterTint = FILTERS.find((f) => f.key === selectedFilter)?.tint || "transparent";

  // STEP 1: INSTAGRAM-STYLE LIVE REELS CAMERA + SIDE GALLERY + MUSIC
  if (step === "camera") {
    return (
      <View style={styles.cameraContainer}>
        {/* Live Camera Preview */}
        {device && hasCam ? (
          <Camera
            ref={cameraRef}
            style={StyleSheet.absoluteFill}
            device={device}
            isActive={isFocused && step === "camera"}
            video
            audio={hasMic}
            torch={flashOn && cameraPosition === "back" ? "on" : "off"}
          />
        ) : (
          <View style={[StyleSheet.absoluteFill, styles.camFallback]}>
            <TixoIcon name="camera" size={52} color="#64748B" />
            <Text style={styles.camHintTitle}>Camera Permission Required</Text>
            <TouchableOpacity onPress={reqCam} style={styles.permBtn}>
              <Text style={{ color: "#fff", fontWeight: "700" }}>Allow Camera</Text>
            </TouchableOpacity>
          </View>
        )}

        {activeFilterTint !== "transparent" && (
          <View pointerEvents="none" style={[StyleSheet.absoluteFillObject, { backgroundColor: activeFilterTint }]} />
        )}

        {/* Hidden Song Player for Shooting with Music */}
        {(selectedMusic?.audio_stream_url || selectedMusic?.audio_url) ? (
          <Video
            source={{ uri: selectedMusic.audio_stream_url || selectedMusic.audio_url }}
            style={{ width: 0, height: 0 }}
            repeat
            paused={!isFocused || !isSongPlaying}
            mixWithOthers="mix"
            disableFocus
            ignoreSilentSwitch="ignore"
          />
        ) : null}

        {/* Top Bar: Close, Flash, Speed, Timer */}
        <View style={styles.cameraTopBar}>
          <TouchableOpacity
            onPress={() => {
              setIsSongPlaying(false);
              nav.goBack();
            }}
            style={styles.camIconBtn}
          >
            <TixoIcon name="close" size={22} color="#fff" />
          </TouchableOpacity>

          <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
            <TouchableOpacity onPress={() => setFlashOn((f) => !f)} style={[styles.camIconBtn, flashOn && { backgroundColor: "#F59E0B" }]}>
              <TixoIcon name="flash" size={18} color="#fff" />
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => setMaxDuration((d) => DURATIONS[(DURATIONS.indexOf(d) + 1) % DURATIONS.length])}
              style={styles.durationPill}
            >
              <Text style={styles.durationText}>{isRecording ? `${recordSeconds}s / ${maxDuration}s` : `${maxDuration}s`}</Text>
            </TouchableOpacity>
          </View>

          <TouchableOpacity
            onPress={() => {
              if (selectedMusic) {
                setIsSongPlaying((p) => !p);
              } else {
                setMusicModalOpen(true);
              }
            }}
            style={styles.addSoundPill}
          >
            <TixoIcon name={isSongPlaying ? "pause" : "music"} size={14} color="#fff" />
            <Text style={styles.addSoundText} numberOfLines={1}>
              {selectedMusic ? selectedMusic.title : "Add sound"}
            </Text>
          </TouchableOpacity>
        </View>

        {/* Left Vertical Instagram-Style Rail */}
        <View style={styles.leftRail}>
          <TouchableOpacity onPress={() => setMusicModalOpen(true)} style={styles.railBtn}>
            <TixoIcon name="music" size={22} color="#fff" />
            <Text style={styles.railLabel}>Music</Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => {
              const idx = FILTERS.findIndex((f) => f.key === selectedFilter);
              setSelectedFilter(FILTERS[(idx + 1) % FILTERS.length].key);
            }}
            style={styles.railBtn}
          >
            <TixoIcon name="filter" size={22} color="#fff" />
            <Text style={styles.railLabel}>{FILTERS.find((f) => f.key === selectedFilter)?.label}</Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => setMaxDuration((d) => DURATIONS[(DURATIONS.indexOf(d) + 1) % DURATIONS.length])}
            style={styles.railBtn}
          >
            <Text style={{ color: "#fff", fontWeight: "900", fontSize: 15 }}>{maxDuration}</Text>
            <Text style={styles.railLabel}>Timer</Text>
          </TouchableOpacity>
        </View>

        {/* Bottom Bar: Gallery, Record Button, Camera Flip */}
        <View style={styles.cameraBottomWrap}>
          <View style={styles.cameraBottomBar}>
            <TouchableOpacity onPress={openGallery} style={styles.sideGalleryBtn}>
              <View style={styles.sideGalleryBox}>
                <TixoIcon name="gallery" size={24} color="#fff" />
              </View>
              <Text style={styles.sideLabel}>Gallery</Text>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={toggleRecord}
              style={[styles.recordOuter, isRecording && { borderColor: "#EF4444" }]}
            >
              <View style={[styles.recordInner, isRecording && styles.recordInnerActive]} />
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => setCameraPosition((p) => (p === "front" ? "back" : "front"))}
              style={styles.sideGalleryBtn}
            >
              <View style={styles.sideGalleryBox}>
                <TixoIcon name="flip" size={22} color="#fff" />
              </View>
              <Text style={styles.sideLabel}>Flip</Text>
            </TouchableOpacity>
          </View>
          <Text style={styles.reelModeTag}>{isRecording ? "RECORDING..." : "REEL"}</Text>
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
            paused={!isFocused || step !== "edit"}
            muted={muteOriginalAudio}
            mixWithOthers="mix"
          />
          {(selectedMusic?.audio_stream_url || selectedMusic?.audio_url) ? (
            <Video
              source={{ uri: selectedMusic.audio_stream_url || selectedMusic.audio_url }}
              style={{ width: 0, height: 0 }}
              repeat
              paused={!isFocused || step !== "edit"}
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
    const previewUri = previewTrack?.audio_stream_url || previewTrack?.audio_url || "";
    return (
      <Modal visible={musicModalOpen} transparent animationType="slide" onRequestClose={() => setMusicModalOpen(false)}>
        <View style={styles.musicBackdrop}>
          <View style={styles.musicSheet}>
            {previewUri ? (
              <Video
                source={{ uri: previewUri }}
                style={{ width: 0, height: 0 }}
                repeat
                paused={!musicModalOpen || !previewPlaying}
                mixWithOthers="mix"
                disableFocus
                ignoreSilentSwitch="ignore"
              />
            ) : null}

            <View style={styles.dragHandle} />
            <View style={styles.musicHeaderRow}>
              <Text style={styles.musicSheetTitle}>Select Music</Text>
              <TouchableOpacity
                onPress={() => {
                  setPreviewPlaying(false);
                  setMusicModalOpen(false);
                }}
              >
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
                    style={[styles.musicTabChip, active && styles.musicTabChipActive]}
                  >
                    <Text style={[styles.musicTabText, active && { color: "#09090B" }]}>{label}</Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>

            {musicLoading ? (
              <ActivityIndicator color="#EC4899" style={{ marginVertical: 30 }} />
            ) : (
              <ScrollView style={{ maxHeight: 360 }}>
                {musicResults.map((track, i) => {
                  const isSelected =
                    (selectedMusic?.external_id && selectedMusic.external_id === track.external_id) ||
                    (selectedMusic?.id && selectedMusic.id === track.id);
                  const isThisPreview =
                    previewPlaying &&
                    ((previewTrack?.external_id && previewTrack.external_id === track.external_id) ||
                      (previewTrack?.id && previewTrack.id === track.id) ||
                      previewTrack?.title === track.title);
                  return (
                    <View key={`${track.external_id || track.id || i}`} style={styles.trackRow}>
                      <TouchableOpacity
                        onPress={() => {
                          if (isThisPreview) {
                            setPreviewPlaying(false);
                          } else {
                            setPreviewTrack(track);
                            setPreviewPlaying(true);
                          }
                        }}
                        style={styles.trackPlayWrap}
                      >
                        {track.cover_url ? (
                          <Image source={{ uri: track.cover_url }} style={styles.trackCover} />
                        ) : (
                          <View style={[styles.trackCover, { backgroundColor: "#27272A", alignItems: "center", justifyContent: "center" }]}>
                            <TixoIcon name="music" size={18} color="#EC4899" />
                          </View>
                        )}
                        <View style={styles.playOverlayBadge}>
                          <TixoIcon name={isThisPreview ? "pause" : "play"} size={12} color="#fff" />
                        </View>
                      </TouchableOpacity>

                      <TouchableOpacity
                        style={{ flex: 1 }}
                        onPress={() => {
                          setPreviewPlaying(false);
                          setSelectedMusic(track);
                          setIsSongPlaying(true);
                          setMusicModalOpen(false);
                        }}
                      >
                        <Text style={[styles.trackTitle, isSelected && { color: "#EC4899" }]} numberOfLines={1}>
                          {track.title}
                        </Text>
                        <Text style={styles.trackArtist} numberOfLines={1}>
                          {track.artist} • {formatDuration(track.duration_seconds)}
                        </Text>
                      </TouchableOpacity>

                      <TouchableOpacity
                        onPress={() => {
                          setPreviewPlaying(false);
                          setSelectedMusic(track);
                          setIsSongPlaying(true);
                          setMusicModalOpen(false);
                        }}
                        style={styles.useSongBtn}
                      >
                        <Text style={{ color: "#fff", fontSize: 11, fontWeight: "800" }}>Use</Text>
                      </TouchableOpacity>

                      <TouchableOpacity onPress={() => handleToggleSaveMusic(track)} style={{ padding: 6 }}>
                        <TixoIcon
                          name={track.is_saved ? "bookmark-filled" : "bookmark"}
                          size={19}
                          color={track.is_saved ? "#EC4899" : "#E2E8F0"}
                        />
                      </TouchableOpacity>
                    </View>
                  );
                })}
                {musicResults.length === 0 && (
                  <Text style={{ color: "#94A3B8", textAlign: "center", marginVertical: 26 }}>No songs found.</Text>
                )}
              </ScrollView>
            )}
          </View>
        </View>
      </Modal>
    );
  }

  // STEP 3: NEW REEL DETAILS
  return (
    <ScrollView style={[styles.detailsContainer, { backgroundColor: theme.bg }]} contentContainerStyle={{ paddingBottom: 40 }}>
      <View style={styles.detailsHeader}>
        <TouchableOpacity onPress={() => setStep("edit")}>
          <TixoIcon name="back" size={24} color={theme.text} />
        </TouchableOpacity>
        <Text style={[styles.detailsTitle, { color: theme.text }]}>New reel</Text>
        <View style={{ width: 24 }} />
      </View>

      {videoAsset && (
        <View style={styles.previewBox}>
          <Video
            source={{ uri: videoAsset.uri }}
            style={StyleSheet.absoluteFillObject}
            resizeMode="cover"
            repeat
            muted
          />
          <View style={styles.previewTag}>
            <Text style={{ color: "#fff", fontSize: 11, fontWeight: "700" }}>Preview</Text>
          </View>
        </View>
      )}

      <TextInput
        value={caption}
        onChangeText={setCaption}
        placeholder="Write a caption and add hashtags... #tixo #trending"
        placeholderTextColor={theme.subtext}
        multiline
        style={[styles.captionInput, { color: theme.text, borderColor: theme.border }]}
      />

      <View style={[styles.detailRow, { borderColor: theme.border }]}>
        <TixoIcon name="tag" size={20} color={theme.text} />
        <TextInput
          value={taggedPeople}
          onChangeText={handleTagSearch}
          placeholder="Tag people (type @username to search)"
          placeholderTextColor={theme.subtext}
          style={{ flex: 1, color: theme.text }}
        />
      </View>
      {tagSuggestions.length > 0 && (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, marginBottom: 10 }}>
          {tagSuggestions.map((u) => (
            <TouchableOpacity
              key={u.id}
              onPress={() => pickTagUser(u.username)}
              style={{ backgroundColor: theme.card, borderWidth: 1, borderColor: theme.primary, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 12 }}
            >
              <Text style={{ color: theme.primary, fontWeight: "700", fontSize: 12 }}>@{u.username}</Text>
            </TouchableOpacity>
          ))}
        </View>
      )}

      <View style={[styles.detailRow, { borderColor: theme.border }]}>
        <TixoIcon name="location" size={20} color={theme.text} />
        <TextInput
          value={location}
          onChangeText={setLocation}
          placeholder="Add real location (GPS or type city)"
          placeholderTextColor={theme.subtext}
          style={{ flex: 1, color: theme.text }}
        />
        <TouchableOpacity
          onPress={detectRealLocation}
          style={{ backgroundColor: theme.primary, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8 }}
        >
          <Text style={{ color: "#fff", fontWeight: "700", fontSize: 11 }}>{detectingLoc ? "..." : "GPS"}</Text>
        </TouchableOpacity>
      </View>

      <TouchableOpacity onPress={() => setMusicModalOpen(true)} style={[styles.detailRow, { borderColor: theme.border }]}>
        <TixoIcon name="music" size={20} color={theme.text} />
        <Text style={{ flex: 1, color: selectedMusic ? theme.primary : theme.text, fontWeight: "600" }}>
          {selectedMusic ? `${selectedMusic.title} • ${selectedMusic.artist}` : "Add music"}
        </Text>
        <Text style={{ color: theme.subtext }}>{">"}</Text>
      </TouchableOpacity>

      <TouchableOpacity
        disabled={uploading}
        onPress={publishReel}
        style={[styles.publishBtn, uploading && { opacity: 0.6 }]}
      >
        {uploading ? (
          <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
            <ActivityIndicator color="#fff" />
            <Text style={styles.publishText}>{uploadStatus || "Uploading..."}</Text>
          </View>
        ) : (
          <Text style={styles.publishText}>Share Reel</Text>
        )}
      </TouchableOpacity>

      {renderMusicModal()}
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  cameraContainer: { flex: 1, backgroundColor: "#09090B" },
  camFallback: { alignItems: "center", justifyContent: "center", backgroundColor: "#09090B", gap: 12 },
  permBtn: { backgroundColor: "#EC4899", paddingHorizontal: 18, paddingVertical: 10, borderRadius: 12 },
  cameraTopBar: {
    position: "absolute",
    top: 16,
    left: 14,
    right: 14,
    zIndex: 20,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  camIconBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: "rgba(0,0,0,0.48)",
    alignItems: "center",
    justifyContent: "center",
  },
  durationPill: {
    backgroundColor: "rgba(0,0,0,0.52)",
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 16,
  },
  durationText: { color: "#fff", fontWeight: "800", fontSize: 12 },
  camTitle: { color: "#fff", fontSize: 17, fontWeight: "800" },
  addSoundPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "rgba(0,0,0,0.52)",
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 18,
    maxWidth: 140,
  },
  addSoundText: { color: "#fff", fontSize: 12, fontWeight: "700" },
  leftRail: {
    position: "absolute",
    left: 14,
    top: "30%",
    zIndex: 20,
    gap: 18,
    alignItems: "center",
  },
  railBtn: {
    alignItems: "center",
    gap: 4,
    backgroundColor: "rgba(0,0,0,0.4)",
    paddingHorizontal: 8,
    paddingVertical: 8,
    borderRadius: 14,
    minWidth: 52,
  },
  railLabel: { color: "#fff", fontSize: 10, fontWeight: "700" },
  camHintTitle: { color: "#fff", fontSize: 17, fontWeight: "700" },
  cameraBottomWrap: {
    position: "absolute",
    bottom: 18,
    left: 0,
    right: 0,
    alignItems: "center",
    zIndex: 20,
  },
  cameraBottomBar: {
    width: "100%",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-around",
    paddingHorizontal: 20,
    paddingBottom: 10,
  },
  sideGalleryBtn: { alignItems: "center", gap: 6 },
  sideGalleryBox: {
    width: 48,
    height: 48,
    borderRadius: 12,
    backgroundColor: "rgba(24,24,27,0.75)",
    borderWidth: 1.5,
    borderColor: "rgba(255,255,255,0.4)",
    alignItems: "center",
    justifyContent: "center",
  },
  sideLabel: { color: "#fff", fontSize: 12, fontWeight: "600" },
  recordOuter: {
    width: 78,
    height: 78,
    borderRadius: 39,
    borderWidth: 4,
    borderColor: "#fff",
    alignItems: "center",
    justifyContent: "center",
  },
  recordInner: { width: 62, height: 62, borderRadius: 31, backgroundColor: "#fff" },
  recordInnerActive: { width: 32, height: 32, borderRadius: 8, backgroundColor: "#EF4444" },
  reelModeTag: { color: "#fff", fontWeight: "800", fontSize: 12, letterSpacing: 1.5 },

  nextPill: { backgroundColor: "#EC4899", paddingHorizontal: 16, paddingVertical: 8, borderRadius: 18 },
  nextPillText: { color: "#fff", fontWeight: "800" },
  editPreviewWrap: { flex: 1, margin: 14, marginTop: 72, borderRadius: 18, overflow: "hidden", backgroundColor: "#000" },
  editControls: { padding: 16, paddingBottom: 26 },
  muteRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 14 },
  filterHeader: { color: "#fff", fontWeight: "800", marginBottom: 10 },
  filterChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "#27272A",
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 14,
  },
  filterChipActive: { backgroundColor: "#EC4899" },
  filterChipText: { color: "#fff", fontWeight: "700", fontSize: 13 },

  musicBackdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.65)", justifyContent: "flex-end" },
  musicSheet: { backgroundColor: "#18181B", borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 16, maxHeight: "82%" },
  dragHandle: { width: 42, height: 4, borderRadius: 2, backgroundColor: "#52525B", alignSelf: "center", marginBottom: 12 },
  musicHeaderRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 10 },
  musicSheetTitle: { color: "#fff", fontSize: 17, fontWeight: "800" },
  musicSearchBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: "#27272A",
    borderRadius: 12,
    paddingHorizontal: 12,
    marginBottom: 12,
  },
  musicSearchInput: { flex: 1, color: "#fff", paddingVertical: 10, fontSize: 14 },
  musicTabChip: {
    backgroundColor: "#27272A",
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 10,
    marginRight: 8,
  },
  musicTabChipActive: { backgroundColor: "#FFFFFF" },
  musicTabText: { color: "#E2E8F0", fontWeight: "700", fontSize: 13 },
  trackRow: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 9 },
  trackPlayWrap: { position: "relative" },
  trackCover: { width: 46, height: 46, borderRadius: 8 },
  playOverlayBadge: {
    position: "absolute",
    bottom: 2,
    right: 2,
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: "rgba(0,0,0,0.7)",
    alignItems: "center",
    justifyContent: "center",
  },
  trackTitle: { color: "#fff", fontWeight: "700", fontSize: 14 },
  trackArtist: { color: "#94A3B8", fontSize: 12, marginTop: 2 },
  useSongBtn: { backgroundColor: "#EC4899", paddingHorizontal: 10, paddingVertical: 5, borderRadius: 8 },

  detailsContainer: { flex: 1, padding: 16 },
  detailsHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 16 },
  detailsTitle: { fontSize: 18, fontWeight: "800" },
  previewBox: { width: 150, height: 220, borderRadius: 16, overflow: "hidden", alignSelf: "center", marginBottom: 16, backgroundColor: "#000" },
  previewTag: { position: "absolute", top: 8, left: 8, backgroundColor: "rgba(0,0,0,0.55)", paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8 },
  captionInput: { borderWidth: 1, borderRadius: 14, padding: 12, minHeight: 84, textAlignVertical: "top", marginBottom: 12 },
  detailRow: { flexDirection: "row", alignItems: "center", gap: 12, borderBottomWidth: 1, paddingVertical: 12 },
  publishBtn: { backgroundColor: "#3B82F6", paddingVertical: 15, borderRadius: 14, alignItems: "center", marginTop: 22 },
  publishText: { color: "#fff", fontWeight: "800", fontSize: 16 },
});
