import React, { useEffect, useState } from "react";
import {
  Dimensions,
  Image,
  Modal,
  Platform,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { TixoIcon } from "./TixoIcon";

interface Props {
  visible: boolean;
  mode: "audio" | "video";
  peerName: string;
  peerAvatar?: string;
  isGroup?: boolean;
  participantCount?: number;
  isConnected?: boolean;
  onEndCall: () => void;
}

const { width: SCREEN_W } = Dimensions.get("window");

// Safe dynamic Camera access (prevents crashes if VisionCamera is unavailable on emulator/device)
let VisionCamera: any = null;
let useCameraDeviceHook: any = null;
try {
  const vc = require("react-native-vision-camera");
  VisionCamera = vc.Camera;
  useCameraDeviceHook = vc.useCameraDevice;
} catch {
  VisionCamera = null;
  useCameraDeviceHook = null;
}

const SelfCameraPreview: React.FC<{ facing: "front" | "back"; cameraOff: boolean; avatar?: string; style: any }> = ({
  facing,
  cameraOff,
  avatar,
  style,
}) => {
  const device = useCameraDeviceHook ? useCameraDeviceHook(facing) : null;
  if (!cameraOff && VisionCamera && device) {
    return (
      <View style={[style, { overflow: "hidden", backgroundColor: "#1E1B4B" }]}>
        <VisionCamera style={StyleSheet.absoluteFillObject} device={device} isActive={true} />
      </View>
    );
  }
  return (
    <View style={[style, { overflow: "hidden", backgroundColor: "#3B0764", alignItems: "center", justifyContent: "center" }]}>
      {avatar ? (
        <Image source={{ uri: avatar }} style={StyleSheet.absoluteFillObject} resizeMode="cover" blurRadius={cameraOff ? 8 : 0} />
      ) : (
        <TixoIcon name={cameraOff ? "video-off" : "profile"} size={28} color="#E9D5FF" />
      )}
      {cameraOff && (
        <View style={[StyleSheet.absoluteFillObject, { backgroundColor: "rgba(0,0,0,0.45)", alignItems: "center", justifyContent: "center" }]}>
          <TixoIcon name="video-off" size={22} color="#fff" />
        </View>
      )}
    </View>
  );
};

export const CallScreenModal: React.FC<Props> = ({
  visible,
  mode,
  peerName,
  peerAvatar,
  isGroup = false,
  participantCount = 1,
  isConnected = false,
  onEndCall,
}) => {
  const [seconds, setSeconds] = useState(0);
  const [callStatus, setCallStatus] = useState<"connecting" | "ringing" | "connected">(isConnected ? "connected" : "connecting");
  const [muted, setMuted] = useState(false);
  const [speaker, setSpeaker] = useState(mode === "video");
  const [cameraOff, setCameraOff] = useState(false);
  const [facing, setFacing] = useState<"front" | "back">("front");
  const [callMode, setCallMode] = useState<"audio" | "video">(mode);

  useEffect(() => {
    setCallMode(mode);
    setSpeaker(mode === "video");
    setCameraOff(false);
    setMuted(false);
    setSeconds(0);
    setCallStatus(isConnected ? "connected" : "connecting");
  }, [visible, mode]);

  useEffect(() => {
    if (!visible) return;
    if (isConnected) {
      setCallStatus("connected");
      return;
    }
    setCallStatus("connecting");
    const ringTimer = setTimeout(() => setCallStatus("ringing"), 2200);
    return () => clearTimeout(ringTimer);
  }, [visible, isConnected]);

  useEffect(() => {
    if (!visible || callStatus !== "connected") return;
    const t = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [visible, callStatus]);

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60).toString().padStart(2, "0");
    const s = (sec % 60).toString().padStart(2, "0");
    return `${m}:${s}`;
  };

  const statusText =
    callStatus === "connected"
      ? formatTimer(seconds)
      : callStatus === "ringing"
      ? "Ringing..."
      : "Connecting...";

  const displayTitle = isGroup ? `${peerName} (${participantCount})` : peerName;
  const initial = (peerName || "T").replace(/^@/, "")[0]?.toUpperCase() || "T";

  if (!visible) return null;

  // ── VIDEO CALL INTERFACE (clean full-screen matching reference) ───────────
  if (callMode === "video") {
    return (
      <Modal visible={visible} animationType="fade" statusBarTranslucent onRequestClose={onEndCall}>
        <View style={styles.videoRoot}>
          <StatusBar barStyle="light-content" backgroundColor="transparent" translucent />

          {/* Full-screen Remote Video / Blurred Avatar Backdrop */}
          {peerAvatar ? (
            <Image source={{ uri: peerAvatar }} style={StyleSheet.absoluteFillObject} resizeMode="cover" />
          ) : (
            <View style={[StyleSheet.absoluteFillObject, { backgroundColor: "#0F172A" }]} />
          )}
          <View style={[StyleSheet.absoluteFillObject, { backgroundColor: "rgba(15,23,42,0.32)" }]} />

          {/* Top Bar: Small Avatar + Name + Call Timer */}
          <View style={styles.videoTopBar}>
            <View style={styles.videoPeerPill}>
              {peerAvatar ? (
                <Image source={{ uri: peerAvatar }} style={styles.videoSmallAvatar} />
              ) : (
                <View style={[styles.videoSmallAvatar, { backgroundColor: "#EC4899", alignItems: "center", justifyContent: "center" }]}>
                  <Text style={{ color: "#fff", fontWeight: "800", fontSize: 16 }}>{initial}</Text>
                </View>
              )}
              <View>
                <Text numberOfLines={1} style={styles.videoPeerName}>{displayTitle}</Text>
                <Text style={styles.videoTimer}>{statusText}</Text>
              </View>
            </View>
          </View>

          {/* Floating PiP Self Camera Card (Top-Right) */}
          <SelfCameraPreview
            facing={facing}
            cameraOff={cameraOff}
            avatar={peerAvatar}
            style={styles.pipCard}
          />

          {/* Connecting / Waiting Badge */}
          {callStatus !== "connected" && (
            <View style={styles.connectingBadge}>
              <Text style={{ color: "#fff", fontSize: 13, fontWeight: "700" }}>{statusText}</Text>
            </View>
          )}

          {/* Bottom 5 Circular Control Buttons */}
          <View style={styles.videoControlsRow}>
            <TouchableOpacity onPress={() => setFacing((f) => (f === "front" ? "back" : "front"))} style={styles.vcItem}>
              <View style={[styles.vcCircle, { backgroundColor: "rgba(30,30,38,0.82)" }]}>
                <TixoIcon name="flip" size={22} color="#FFFFFF" />
              </View>
              <Text style={styles.vcLabel}>Flip</Text>
            </TouchableOpacity>

            <TouchableOpacity onPress={() => setMuted((m) => !m)} style={styles.vcItem}>
              <View style={[styles.vcCircle, { backgroundColor: muted ? "#18181B" : "#FFFFFF" }]}>
                <TixoIcon name={muted ? "mic-off" : "mic"} size={22} color={muted ? "#FFFFFF" : "#111827"} />
              </View>
              <Text style={styles.vcLabel}>{muted ? "Muted" : "Mic"}</Text>
            </TouchableOpacity>

            <TouchableOpacity onPress={() => setSpeaker((s) => !s)} style={styles.vcItem}>
              <View style={[styles.vcCircle, { backgroundColor: speaker ? "#FFFFFF" : "rgba(30,30,38,0.82)" }]}>
                <TixoIcon name={speaker ? "speaker" : "volume-off"} size={22} color={speaker ? "#111827" : "#FFFFFF"} />
              </View>
              <Text style={styles.vcLabel}>Speaker</Text>
            </TouchableOpacity>

            <TouchableOpacity onPress={() => setCameraOff((c) => !c)} style={styles.vcItem}>
              <View style={[styles.vcCircle, { backgroundColor: cameraOff ? "rgba(30,30,38,0.82)" : "#FFFFFF" }]}>
                <TixoIcon name={cameraOff ? "video-off" : "video"} size={22} color={cameraOff ? "#FFFFFF" : "#111827"} />
              </View>
              <Text style={styles.vcLabel}>{cameraOff ? "Cam Off" : "Camera"}</Text>
            </TouchableOpacity>

            <TouchableOpacity onPress={onEndCall} style={styles.vcItem}>
              <View style={[styles.vcCircle, { backgroundColor: "#FB7185" }]}>
                <TixoIcon name="close" size={26} color="#FFFFFF" />
              </View>
              <Text style={styles.vcLabel}>End</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    );
  }

  // ── AUDIO CALL INTERFACE (clean minimal white matching reference) ─────────
  return (
    <Modal visible={visible} animationType="fade" statusBarTranslucent onRequestClose={onEndCall}>
      <View style={styles.audioRoot}>
        <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />

        {/* Subtle Top Timer */}
        <Text style={styles.audioTimer}>{statusText}</Text>

        {/* Centered Large Circular Avatar + Name */}
        <View style={styles.audioCenter}>
          <View style={styles.audioAvatarWrap}>
            {peerAvatar ? (
              <Image source={{ uri: peerAvatar }} style={styles.audioAvatar} />
            ) : (
              <View style={[styles.audioAvatar, { backgroundColor: "#E2E8F0", alignItems: "center", justifyContent: "center" }]}>
                <Text style={{ color: "#334155", fontSize: 56, fontWeight: "800" }}>{initial}</Text>
              </View>
            )}
          </View>
          <Text style={styles.audioName}>{displayTitle}</Text>
          {callStatus !== "connected" && <Text style={styles.audioStatus}>Waiting for answer...</Text>}
        </View>

        {/* Bottom 3 Circular Buttons: Speaker | Mute Mic | End Call */}
        <View style={styles.audioControlsRow}>
          <TouchableOpacity
            onPress={() => setSpeaker((s) => !s)}
            style={[styles.acCircle, { backgroundColor: speaker ? "#EC4899" : "#0F172A" }]}
          >
            <TixoIcon name={speaker ? "speaker" : "volume-off"} size={28} color="#FFFFFF" />
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => setMuted((m) => !m)}
            style={[styles.acCircle, { backgroundColor: muted ? "#EC4899" : "#0F172A" }]}
          >
            <TixoIcon name={muted ? "mic-off" : "mic"} size={28} color="#FFFFFF" />
          </TouchableOpacity>

          <TouchableOpacity onPress={onEndCall} style={[styles.acCircle, { backgroundColor: "#DC2626" }]}>
            <TixoIcon name="phone-off" size={28} color="#FFFFFF" />
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  // Audio Call Styles (clean minimal light)
  audioRoot: {
    flex: 1,
    backgroundColor: "#FFFFFF",
    justifyContent: "space-between",
    alignItems: "center",
    paddingTop: Platform.OS === "android" ? 86 : 96,
    paddingBottom: 68,
    paddingHorizontal: 28,
  },
  audioTimer: {
    color: "#334155",
    fontSize: 22,
    fontWeight: "500",
    letterSpacing: 1,
  },
  audioCenter: {
    alignItems: "center",
    marginTop: -40,
  },
  audioAvatarWrap: {
    width: 176,
    height: 176,
    borderRadius: 88,
    overflow: "hidden",
    backgroundColor: "#F1F5F9",
    elevation: 6,
    shadowColor: "#000",
    shadowOpacity: 0.14,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
    marginBottom: 24,
  },
  audioAvatar: {
    width: "100%",
    height: "100%",
  },
  audioName: {
    color: "#1F2937",
    fontSize: 24,
    fontWeight: "700",
    letterSpacing: 0.2,
  },
  audioStatus: {
    color: "#64748B",
    fontSize: 13,
    marginTop: 6,
    fontWeight: "500",
  },
  audioControlsRow: {
    width: "100%",
    flexDirection: "row",
    justifyContent: "space-around",
    alignItems: "center",
    paddingHorizontal: 10,
  },
  acCircle: {
    width: 68,
    height: 68,
    borderRadius: 34,
    alignItems: "center",
    justifyContent: "center",
  },

  // Video Call Styles (full-screen PiP)
  videoRoot: {
    flex: 1,
    backgroundColor: "#09090B",
  },
  videoTopBar: {
    position: "absolute",
    top: Platform.OS === "android" ? 48 : 58,
    left: 18,
    right: 130,
    zIndex: 10,
  },
  videoPeerPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  videoSmallAvatar: {
    width: 44,
    height: 44,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: "rgba(255,255,255,0.65)",
  },
  videoPeerName: {
    color: "#FFFFFF",
    fontSize: 16,
    fontWeight: "800",
    maxWidth: SCREEN_W * 0.45,
    textShadowColor: "rgba(0,0,0,0.65)",
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 4,
  },
  videoTimer: {
    color: "rgba(255,255,255,0.88)",
    fontSize: 13,
    fontWeight: "600",
    marginTop: 1,
  },
  pipCard: {
    position: "absolute",
    top: Platform.OS === "android" ? 96 : 108,
    right: 16,
    width: 106,
    height: 152,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: "rgba(255,255,255,0.35)",
    zIndex: 12,
    elevation: 8,
  },
  connectingBadge: {
    position: "absolute",
    alignSelf: "center",
    top: "46%",
    backgroundColor: "rgba(0,0,0,0.55)",
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 18,
  },
  videoControlsRow: {
    position: "absolute",
    bottom: 42,
    left: 12,
    right: 12,
    flexDirection: "row",
    justifyContent: "space-around",
    alignItems: "flex-start",
    zIndex: 15,
  },
  vcItem: {
    alignItems: "center",
    width: 62,
  },
  vcCircle: {
    width: 54,
    height: 54,
    borderRadius: 27,
    alignItems: "center",
    justifyContent: "center",
  },
  vcLabel: {
    color: "#FFFFFF",
    fontSize: 11,
    fontWeight: "600",
    marginTop: 6,
    textShadowColor: "rgba(0,0,0,0.7)",
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 3,
  },
});
