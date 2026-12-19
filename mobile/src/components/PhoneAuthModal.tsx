import AsyncStorage from "@react-native-async-storage/async-storage";
import React, { useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { launchImageLibrary } from "react-native-image-picker";
import Svg, { Path } from "react-native-svg";
import { api, uploadFileToCloudinary } from "../services/api";
import { TixoIcon } from "./TixoIcon";

interface Props {
  visible: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

const GoogleGIcon: React.FC<{ size?: number }> = ({ size = 22 }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24">
    <Path
      fill="#4285F4"
      d="M23.5 12.27c0-.82-.07-1.64-.21-2.43H12v4.61h6.45a5.52 5.52 0 0 1-2.39 3.62v3h3.87c2.26-2.08 3.57-5.15 3.57-8.8z"
    />
    <Path
      fill="#34A853"
      d="M12 24c3.24 0 5.96-1.07 7.94-2.92l-3.87-3c-1.07.72-2.45 1.15-4.07 1.15-3.13 0-5.78-2.11-6.73-4.96H1.28v3.11A12 12 0 0 0 12 24z"
    />
    <Path
      fill="#FBBC05"
      d="M5.27 14.27a7.2 7.2 0 0 1 0-4.54V6.62H1.28a12 12 0 0 0 0 10.76l3.99-3.11z"
    />
    <Path
      fill="#EA4335"
      d="M12 4.77c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.23 0 12 0A12 12 0 0 0 1.28 6.62l3.99 3.11c.95-2.85 3.6-4.96 6.73-4.96z"
    />
  </Svg>
);

export const PhoneAuthModal: React.FC<Props> = ({ visible, onClose, onSuccess }) => {
  const [view, setView] = useState<"menu" | "phone" | "email" | "setup_profile">("menu");
  const [loading, setLoading] = useState(false);

  // First-time Google Login Profile Setup state
  const [setupUsername, setSetupUsername] = useState("");
  const [setupName, setSetupName] = useState("");
  const [setupAvatarUrl, setSetupAvatarUrl] = useState("");
  const [uploadingAvatar, setUploadingAvatar] = useState(false);

  // Phone OTP state (Firebase primary + safe fallback)
  const [phone, setPhone] = useState("");
  const [otp, setOtp] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [firebaseConfirm, setFirebaseConfirm] = useState<any>(null);
  const [useBackendFallback, setUseBackendFallback] = useState(false);

  // Email Login/Signup state
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [emailOtp, setEmailOtp] = useState("");
  const [emailOtpSent, setEmailOtpSent] = useState(false);

  const storeTokensOnly = async (tokens: { access: string; refresh: string }) => {
    await AsyncStorage.multiSet([
      ["access_token", tokens.access],
      ["refresh_token", tokens.refresh],
      ["tixo_session_saved_at", String(Date.now())],
    ]);
  };

  const finishLogin = async () => {
    setView("menu");
    onSuccess();
    onClose();
  };

  const savePersistentTokens = async (tokens: { access: string; refresh: string }) => {
    await storeTokensOnly(tokens);
    await finishLogin();
  };

  // ── 1. GOOGLE SIGN-IN (Native Account Picker, ZERO OTP) ─────────────────
  const handleGoogleLogin = async () => {
    setLoading(true);
    try {
      let GoogleSignin: any = null;
      try {
        GoogleSignin = require("@react-native-google-signin/google-signin").GoogleSignin;
      } catch {
        GoogleSignin = null;
      }

      if (!GoogleSignin) {
        setLoading(false);
        Alert.alert(
          "Google Sign-In Package Needed",
          "Mobile folder me ek baar ye command chalakar APK rebuild karein:\nnpm install @react-native-google-signin/google-signin\n\nIsse phone ka real Gmail Account Picker turant khulega (bina OTP ke)!",
          [
            { text: "Email Login", onPress: () => setView("email") },
            { text: "OK", style: "cancel" },
          ]
        );
        return;
      }

      // Safe configure (uses google-services.json OAuth client on Android automatically)
      try {
        GoogleSignin.configure({
          webClientId: "268790001707-d0rkc3tar7gti3ju208rqgkvudlcj1ef.apps.googleusercontent.com", scopes: ["email", "profile"],
        });
      } catch {}

      await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
      const userInfo = await GoogleSignin.signIn();
      const idToken = userInfo?.idToken || userInfo?.data?.idToken;
      if (!idToken) {
        throw new Error(
          "Google ID token nahi mila. Firebase Console -> Authentication -> Sign-in method -> Google ON karke apna SHA-1 add karein."
        );
      }

      const res = await api.googleAuth(idToken);
      await storeTokensOnly(res.data.tokens);

      // First-time Google user? Show Username & Profile Photo setup screen!
      if (res.data.is_new_user) {
        const u = res.data.user || {};
        setSetupUsername(u.username || "");
        setSetupName(u.full_name || "");
        setSetupAvatarUrl(u.avatar_url || u.avatar || "");
        setView("setup_profile");
        return;
      }

      await finishLogin();
    } catch (e: any) {
      const msg = e?.response?.data?.detail || e?.message || "Google Login fail ho gaya.";
      if (!String(msg).toLowerCase().includes("cancel")) {
        Alert.alert("Google Login", msg);
      }
    } finally {
      setLoading(false);
    }
  };

  // Pick custom profile photo during first-time Google setup
  const pickSetupAvatar = async () => {
    try {
      const res = await launchImageLibrary({ mediaType: "photo", quality: 0.85 });
      const asset = res.assets?.[0];
      if (!asset?.uri) return;
      setSetupAvatarUrl(asset.uri); // Show instant local preview
      setUploadingAvatar(true);
      try {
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
          setSetupAvatarUrl(url);
        }
      } catch {
        // Keep selected photo gracefully if Cloudinary isn't ready
      } finally {
        setUploadingAvatar(false);
      }
    } catch {
      Alert.alert("Photo", "Gallery se photo select nahi ho paya.");
    }
  };

  const saveGoogleProfileSetup = async () => {
    const cleanUname = setupUsername.trim().toLowerCase().replace(/[^a-z0-9_]/g, "");
    if (cleanUname.length < 3) {
      return Alert.alert("Invalid Username", "Kam se kam 3 letter ka username daalein.");
    }
    setLoading(true);
    try {
      const payload: any = {
        username: cleanUname,
        full_name: setupName.trim() || cleanUname,
      };
      if (setupAvatarUrl && setupAvatarUrl.startsWith("http")) {
        payload.avatar_url = setupAvatarUrl;
      }
      await api.updateMe(payload);
      await finishLogin();
    } catch (e: any) {
      Alert.alert(
        "Username Unavailable",
        e?.response?.data?.username?.[0] || e?.response?.data?.detail || "Koi dusra username try karein."
      );
    } finally {
      setLoading(false);
    }
  };

  // ── 2. FIREBASE PHONE OTP (+ Backend OTP fallback if Blaze pending) ──────
  const formatPhone = (raw: string) => {
    const cleaned = raw.replace(/[\s\-()]+/g, "");
    if (cleaned.startsWith("+")) return cleaned;
    const digits = cleaned.replace(/\D/g, "");
    return digits.length === 10 ? `+91${digits}` : `+${digits}`;
  };

  const sendPhoneOtp = async () => {
    const digits = phone.replace(/\D/g, "");
    if (digits.length < 10) {
      return Alert.alert("Invalid Number", "Apna 10-digit real mobile number daalein.");
    }
    const formatted = formatPhone(phone);
    setLoading(true);
    try {
      if (!useBackendFallback) {
        try {
          const authMod = require("@react-native-firebase/auth").default;
          const confirmation = await authMod().signInWithPhoneNumber(formatted);
          setFirebaseConfirm(confirmation);
          setOtpSent(true);
          setLoading(false);
          Alert.alert("OTP Sent", "Firebase SMS OTP aapke phone par bhej diya gaya hai.");
          return;
        } catch {
          setFirebaseConfirm(null);
          setUseBackendFallback(true);
        }
      }
      const res = await api.requestOtp(formatted, "login");
      setOtpSent(true);
      Alert.alert(
        "OTP Sent",
        res.data?.debug_otp ? `OTP: ${res.data.debug_otp}` : "Check your SMS / Render Logs."
      );
    } catch (e: any) {
      Alert.alert("Error", e?.response?.data?.detail || "OTP send nahi ho paya.");
    } finally {
      setLoading(false);
    }
  };

  const verifyPhoneOtp = async () => {
    if (!otp.trim()) return Alert.alert("Enter OTP", "6-digit OTP daalein.");
    setLoading(true);
    try {
      if (firebaseConfirm && !useBackendFallback) {
        const cred = await firebaseConfirm.confirm(otp.trim());
        const idToken = await cred.user.getIdToken();
        const res = await api.firebasePhoneAuth(idToken);
        await savePersistentTokens(res.data.tokens);
        return;
      }
      const res = await api.phoneQuickAuth(formatPhone(phone), otp.trim());
      await savePersistentTokens(res.data.tokens);
    } catch (e: any) {
      Alert.alert("Login Failed", e?.response?.data?.detail || "Invalid ya expired OTP.");
    } finally {
      setLoading(false);
    }
  };

  // ── 3. EMAIL LOGIN (Password or OTP) ─────────────────────────────────────
  const sendEmailOtp = async () => {
    const clean = email.trim().toLowerCase();
    if (!clean.includes("@")) return Alert.alert("Invalid Email", "Sahi email address daalein.");
    setLoading(true);
    try {
      const res = await api.requestOtp(clean, "login");
      setEmailOtpSent(true);
      Alert.alert("OTP Sent", res.data?.debug_otp ? `OTP: ${res.data.debug_otp}` : "Check your Email.");
    } catch (e: any) {
      Alert.alert("Error", e?.response?.data?.detail || "Email OTP failed.");
    } finally {
      setLoading(false);
    }
  };

  const submitEmailLogin = async () => {
    const clean = email.trim().toLowerCase();
    if (!clean) return Alert.alert("Email Required", "Apna email ya username daalein.");
    if (!password.trim() && !emailOtp.trim()) {
      return Alert.alert("Required", "Password ya 6-digit OTP daalein.");
    }
    setLoading(true);
    try {
      const res = await api.login({
        username_or_identifier: clean,
        password: password.trim() || undefined,
        otp: emailOtp.trim() || undefined,
      });
      await savePersistentTokens(res.data.tokens);
    } catch (e: any) {
      Alert.alert("Login Failed", e?.response?.data?.detail || "Invalid email/password/OTP.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal visible={visible} animationType="fade" transparent={false} statusBarTranslucent onRequestClose={onClose}>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={styles.root}>
        {/* Decorative Purple/Magenta Ambient Glows */}
        <View style={styles.glowTop} />
        <View style={styles.glowRight} />
        <View style={styles.glowBottom} />

        {/* Close Button (hidden on setup_profile, use Skip instead) */}
        {view !== "setup_profile" && (
          <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
            <TixoIcon name="close" size={22} color="#E4E4E7" />
          </TouchableOpacity>
        )}

        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          {/* Brand Header */}
          <View style={styles.brandRow}>
            <Image source={require("../../assets/tixo_logo.png")} style={styles.logoImg} />
            <View>
              <Text style={styles.brandTitle}>TIXO</Text>
              <Text style={styles.brandTag}>Watch • Create • Connect</Text>
            </View>
          </View>

          <Text style={styles.welcomeTitle}>
            {view === "setup_profile" ? "Setup Your Profile" : "Welcome Back!"}
          </Text>
          <Text style={styles.welcomeSub}>
            {view === "menu"
              ? "Login to continue"
              : view === "setup_profile"
              ? "Pehli baar login par apna Username aur Photo set karein"
              : view === "phone"
              ? "Firebase Phone Verification (1 Number = 1 ID)"
              : "Login with Email or Username"}
          </Text>

          {view === "menu" && (
            <View style={styles.buttonsWrap}>
              {/* PRIMARY: Continue with Google (Native Gmail Picker, ZERO OTP) */}
              <TouchableOpacity
                activeOpacity={0.9}
                disabled={loading}
                onPress={handleGoogleLogin}
                style={styles.googleBtn}
              >
                <View style={styles.btnLeft}>
                  <GoogleGIcon size={22} />
                  <Text style={styles.googleBtnText}>Continue with Google</Text>
                </View>
                {loading ? (
                  <ActivityIndicator color="#111827" size="small" />
                ) : (
                  <TixoIcon name="chevron-right" size={20} color="#111827" />
                )}
              </TouchableOpacity>

              {/* SECONDARY: Continue with Phone Number (Firebase) */}
              <TouchableOpacity
                activeOpacity={0.85}
                onPress={() => {
                  setOtpSent(false);
                  setOtp("");
                  setView("phone");
                }}
                style={styles.outlineBtn}
              >
                <View style={styles.btnLeft}>
                  <TixoIcon name="phone" size={20} color="#FFFFFF" />
                  <Text style={styles.outlineBtnText}>Continue with Phone Number</Text>
                </View>
                <TixoIcon name="chevron-right" size={20} color="#E4E4E7" />
              </TouchableOpacity>

              {/* OR Divider */}
              <View style={styles.orRow}>
                <View style={styles.orLine} />
                <Text style={styles.orText}>OR</Text>
                <View style={styles.orLine} />
              </View>

              {/* TERTIARY: Continue with Email */}
              <TouchableOpacity
                activeOpacity={0.85}
                onPress={() => setView("email")}
                style={styles.emailBtn}
              >
                <View style={styles.btnLeft}>
                  <TixoIcon name="mail" size={20} color="#FFFFFF" />
                  <Text style={styles.outlineBtnText}>Continue with Email</Text>
                </View>
                <TixoIcon name="chevron-right" size={20} color="#E4E4E7" />
              </TouchableOpacity>
            </View>
          )}

          {/* FIRST-TIME GOOGLE LOGIN: USERNAME & PROFILE PHOTO SETUP */}
          {view === "setup_profile" && (
            <View style={styles.formCard}>
              <TouchableOpacity onPress={pickSetupAvatar} style={styles.setupAvatarWrap}>
                {setupAvatarUrl ? (
                  <Image source={{ uri: setupAvatarUrl }} style={styles.setupAvatarImg} />
                ) : (
                  <View style={[styles.setupAvatarImg, { backgroundColor: "#27272A", alignItems: "center", justifyContent: "center" }]}>
                    <TixoIcon name="camera" size={28} color="#C084FC" />
                  </View>
                )}
                <View style={styles.setupCameraBadge}>
                  {uploadingAvatar ? (
                    <ActivityIndicator size="small" color="#fff" />
                  ) : (
                    <TixoIcon name="gallery" size={14} color="#fff" />
                  )}
                </View>
              </TouchableOpacity>
              <Text style={{ color: "#C084FC", fontSize: 12.5, fontWeight: "700", textAlign: "center", marginBottom: 14 }}>
                {uploadingAvatar ? "Uploading photo..." : "Tap to change Profile Photo"}
              </Text>

              <Text style={styles.fieldLabel}>Full Name</Text>
              <TextInput
                placeholder="Your Name"
                placeholderTextColor="#71717A"
                value={setupName}
                onChangeText={setSetupName}
                style={styles.input}
              />

              <Text style={styles.fieldLabel}>Username (@unique)</Text>
              <TextInput
                autoCapitalize="none"
                placeholder="e.g. rahul_creates"
                placeholderTextColor="#71717A"
                value={setupUsername}
                onChangeText={(t) => setSetupUsername(t.toLowerCase().replace(/[^a-z0-9_]/g, ""))}
                style={styles.input}
              />

              <TouchableOpacity
                onPress={saveGoogleProfileSetup}
                disabled={loading || uploadingAvatar}
                style={styles.primaryActionBtn}
              >
                {loading ? (
                  <ActivityIndicator color="#fff" />
                ) : (
                  <Text style={styles.primaryActionText}>Save & Open TIXO</Text>
                )}
              </TouchableOpacity>

              <TouchableOpacity onPress={finishLogin} style={styles.backLink}>
                <Text style={{ color: "#A1A1AA", fontWeight: "700", fontSize: 13 }}>Skip for now</Text>
              </TouchableOpacity>
            </View>
          )}

          {view === "phone" && (
            <View style={styles.formCard}>
              <Text style={styles.fieldLabel}>Mobile Number (+91)</Text>
              <View style={styles.inputRow}>
                <TextInput
                  keyboardType="phone-pad"
                  placeholder="10-digit number"
                  placeholderTextColor="#71717A"
                  value={phone}
                  onChangeText={setPhone}
                  style={[styles.input, { flex: 1, marginBottom: 0 }]}
                />
                <TouchableOpacity onPress={sendPhoneOtp} disabled={loading} style={styles.getOtpBtn}>
                  <Text style={{ color: "#fff", fontWeight: "800", fontSize: 13 }}>
                    {otpSent ? "Resend" : "Get OTP"}
                  </Text>
                </TouchableOpacity>
              </View>

              <Text style={[styles.fieldLabel, { marginTop: 14 }]}>6-Digit OTP</Text>
              <TextInput
                keyboardType="numeric"
                placeholder="Enter 6-digit OTP"
                placeholderTextColor="#71717A"
                value={otp}
                onChangeText={setOtp}
                style={styles.input}
              />

              <TouchableOpacity onPress={verifyPhoneOtp} disabled={loading} style={styles.primaryActionBtn}>
                {loading ? (
                  <ActivityIndicator color="#fff" />
                ) : (
                  <Text style={styles.primaryActionText}>Verify & Stay Logged In</Text>
                )}
              </TouchableOpacity>

              <TouchableOpacity onPress={() => setView("menu")} style={styles.backLink}>
                <Text style={{ color: "#C084FC", fontWeight: "700", fontSize: 13 }}>← Back to Login Options</Text>
              </TouchableOpacity>
            </View>
          )}

          {view === "email" && (
            <View style={styles.formCard}>
              <Text style={styles.fieldLabel}>Email or Username</Text>
              <TextInput
                autoCapitalize="none"
                keyboardType="email-address"
                placeholder="name@gmail.com or username"
                placeholderTextColor="#71717A"
                value={email}
                onChangeText={setEmail}
                style={styles.input}
              />

              <Text style={styles.fieldLabel}>Password</Text>
              <TextInput
                secureTextEntry
                placeholder="Enter password (or use OTP below)"
                placeholderTextColor="#71717A"
                value={password}
                onChangeText={setPassword}
                style={styles.input}
              />

              <View style={styles.inputRow}>
                <TextInput
                  keyboardType="numeric"
                  placeholder="Email OTP (optional)"
                  placeholderTextColor="#71717A"
                  value={emailOtp}
                  onChangeText={setEmailOtp}
                  style={[styles.input, { flex: 1, marginBottom: 0 }]}
                />
                <TouchableOpacity onPress={sendEmailOtp} disabled={loading} style={styles.getOtpBtn}>
                  <Text style={{ color: "#fff", fontWeight: "800", fontSize: 13 }}>
                    {emailOtpSent ? "Resend" : "Send OTP"}
                  </Text>
                </TouchableOpacity>
              </View>

              <TouchableOpacity onPress={submitEmailLogin} disabled={loading} style={[styles.primaryActionBtn, { marginTop: 16 }]}>
                {loading ? (
                  <ActivityIndicator color="#fff" />
                ) : (
                  <Text style={styles.primaryActionText}>Login & Stay Signed In</Text>
                )}
              </TouchableOpacity>

              <TouchableOpacity onPress={() => setView("menu")} style={styles.backLink}>
                <Text style={{ color: "#C084FC", fontWeight: "700", fontSize: 13 }}>← Back to Login Options</Text>
              </TouchableOpacity>
            </View>
          )}

          <Text style={styles.termsText}>
            By continuing, you agree to our{" "}
            <Text style={styles.termsLink}>Terms of Service</Text> and{" "}
            <Text style={styles.termsLink}>Privacy Policy</Text>
          </Text>

          <Text style={styles.sessionNote}>
            Persistent Session Active • Ek baar login karne par saalon tak login save rehta hai
          </Text>
        </ScrollView>
      </KeyboardAvoidingView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: "#07030F",
  },
  glowTop: {
    position: "absolute",
    top: -90,
    left: -70,
    width: 280,
    height: 280,
    borderRadius: 140,
    backgroundColor: "rgba(236, 72, 153, 0.28)",
  },
  glowRight: {
    position: "absolute",
    top: "30%",
    right: -110,
    width: 260,
    height: 260,
    borderRadius: 130,
    backgroundColor: "rgba(139, 92, 246, 0.30)",
  },
  glowBottom: {
    position: "absolute",
    bottom: -100,
    left: "20%",
    width: 260,
    height: 260,
    borderRadius: 130,
    backgroundColor: "rgba(168, 85, 247, 0.22)",
  },
  closeBtn: {
    position: "absolute",
    top: Platform.OS === "android" ? 42 : 52,
    right: 20,
    zIndex: 20,
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: "rgba(255,255,255,0.10)",
    alignItems: "center",
    justifyContent: "center",
  },
  scroll: {
    flexGrow: 1,
    justifyContent: "center",
    paddingHorizontal: 26,
    paddingTop: 72,
    paddingBottom: 38,
  },
  brandRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 14,
    marginBottom: 36,
  },
  logoImg: {
    width: 58,
    height: 58,
    borderRadius: 16,
  },
  brandTitle: {
    color: "#FFFFFF",
    fontSize: 40,
    fontWeight: "900",
    letterSpacing: 1.5,
  },
  brandTag: {
    color: "#E4E4E7",
    fontSize: 12.5,
    fontWeight: "600",
    letterSpacing: 0.4,
  },
  welcomeTitle: {
    color: "#EC4899",
    fontSize: 30,
    fontWeight: "900",
    textAlign: "center",
    marginBottom: 6,
  },
  welcomeSub: {
    color: "#F4F4F5",
    fontSize: 15,
    fontWeight: "500",
    textAlign: "center",
    marginBottom: 28,
  },
  buttonsWrap: {
    gap: 14,
  },
  btnLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
  },
  googleBtn: {
    backgroundColor: "#FFFFFF",
    borderRadius: 30,
    paddingVertical: 16,
    paddingHorizontal: 22,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    elevation: 4,
  },
  googleBtnText: {
    color: "#111827",
    fontSize: 16,
    fontWeight: "800",
  },
  outlineBtn: {
    backgroundColor: "rgba(17, 12, 32, 0.72)",
    borderRadius: 30,
    borderWidth: 1.4,
    borderColor: "rgba(255,255,255,0.62)",
    paddingVertical: 15,
    paddingHorizontal: 22,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  emailBtn: {
    backgroundColor: "rgba(28, 18, 48, 0.72)",
    borderRadius: 30,
    borderWidth: 1.2,
    borderColor: "rgba(192,132,252,0.52)",
    paddingVertical: 15,
    paddingHorizontal: 22,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  outlineBtnText: {
    color: "#FFFFFF",
    fontSize: 15.5,
    fontWeight: "700",
  },
  orRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginVertical: 4,
  },
  orLine: {
    flex: 1,
    height: 1,
    backgroundColor: "rgba(255,255,255,0.20)",
  },
  orText: {
    color: "#D4D4D8",
    fontSize: 12.5,
    fontWeight: "700",
    letterSpacing: 1,
  },
  formCard: {
    backgroundColor: "rgba(20, 14, 34, 0.90)",
    borderRadius: 20,
    borderWidth: 1,
    borderColor: "rgba(192,132,252,0.35)",
    padding: 18,
  },
  setupAvatarWrap: {
    alignSelf: "center",
    width: 92,
    height: 92,
    marginBottom: 8,
  },
  setupAvatarImg: {
    width: 92,
    height: 92,
    borderRadius: 46,
    borderWidth: 2.5,
    borderColor: "#EC4899",
  },
  setupCameraBadge: {
    position: "absolute",
    bottom: 0,
    right: 0,
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: "#EC4899",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 2,
    borderColor: "#140E22",
  },
  fieldLabel: {
    color: "#E4E4E7",
    fontSize: 12,
    fontWeight: "700",
    marginBottom: 6,
  },
  inputRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  input: {
    backgroundColor: "#18181B",
    color: "#FFFFFF",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#3F3F46",
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 14.5,
    marginBottom: 12,
  },
  getOtpBtn: {
    backgroundColor: "#9333EA",
    paddingHorizontal: 16,
    paddingVertical: 13,
    borderRadius: 12,
  },
  primaryActionBtn: {
    backgroundColor: "#EC4899",
    paddingVertical: 14,
    borderRadius: 28,
    alignItems: "center",
    marginTop: 4,
  },
  primaryActionText: {
    color: "#FFFFFF",
    fontWeight: "800",
    fontSize: 15,
  },
  backLink: {
    marginTop: 14,
    alignItems: "center",
  },
  termsText: {
    color: "#A1A1AA",
    fontSize: 12,
    textAlign: "center",
    marginTop: 28,
    lineHeight: 18,
  },
  termsLink: {
    color: "#C084FC",
    fontWeight: "700",
  },
  sessionNote: {
    color: "#71717A",
    fontSize: 11,
    textAlign: "center",
    marginTop: 10,
  },
});
