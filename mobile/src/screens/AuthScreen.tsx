import AsyncStorage from "@react-native-async-storage/async-storage";
import React, { useState } from "react";
import { Alert, StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";
import { useAppTheme } from "../../App";
import { api } from "../services/api";

export const AuthScreen: React.FC<{ onAuthenticated: () => void }> = ({ onAuthenticated }) => {
  const { theme } = useAppTheme();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [identifier, setIdentifier] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [otp, setOtp] = useState("");
  const [otpSent, setOtpSent] = useState(false);

  const handleRequestOtp = async () => {
    const cleanId = identifier.trim();
    if (!cleanId) return Alert.alert("Error", mode === "register" ? "Apna real 10-digit mobile number daalein" : "Enter phone or username");
    if (mode === "register") {
      const digits = cleanId.replace(/\D/g, "");
      if (digits.length < 10 || digits.length > 15 || new Set(digits.slice(-10)).size <= 1) {
        return Alert.alert("Invalid Mobile Number", "Tixo ID sirf real 10-digit mobile number se hi banegi. Ek number se ek hi ID ban sakti hai.");
      }
    }
    try {
      const res = await api.requestOtp(identifier.trim(), mode);
      setOtpSent(true);
      Alert.alert("OTP Sent", res.data.debug_otp ? `OTP: ${res.data.debug_otp}` : "Check your SMS/Email");
    } catch (e: any) {
      Alert.alert("Error", e.response?.data?.detail || "Failed to send OTP");
    }
  };

  const handleSubmit = async () => {
    try {
      const res =
        mode === "register"
          ? await api.register({ username: username.trim(), identifier: identifier.trim(), otp: otp.trim(), password })
          : await api.login({ username_or_identifier: identifier.trim(), password: password || undefined, otp: otp || undefined });

      await AsyncStorage.setItem("access_token", res.data.tokens.access);
      await AsyncStorage.setItem("refresh_token", res.data.tokens.refresh);
      onAuthenticated();
    } catch (e: any) {
      Alert.alert("Auth Error", JSON.stringify(e.response?.data || "Authentication failed"));
    }
  };

  return (
    <View style={[styles.container, { backgroundColor: theme.bg }]}>
      <Text style={[styles.logo, { color: theme.primary }]}>Tixo</Text>
      <Text style={[styles.sub, { color: theme.subtext }]}>Short Videos • Live • Creator Coins</Text>

      <View style={styles.tabRow}>
        <TouchableOpacity onPress={() => setMode("login")} style={[styles.tab, mode === "login" && { borderBottomColor: theme.primary, borderBottomWidth: 2 }]}>
          <Text style={{ color: theme.text, fontWeight: "700" }}>Login</Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={() => setMode("register")} style={[styles.tab, mode === "register" && { borderBottomColor: theme.primary, borderBottomWidth: 2 }]}>
          <Text style={{ color: theme.text, fontWeight: "700" }}>Register</Text>
        </TouchableOpacity>
      </View>

      {mode === "register" && (
        <TextInput
          placeholder="Username (e.g. rahul_creates)"
          placeholderTextColor={theme.subtext}
          value={username}
          onChangeText={setUsername}
          style={[styles.input, { backgroundColor: theme.card, color: theme.text, borderColor: theme.border }]}
        />
      )}

      <TextInput
        placeholder={mode === "login" ? "Username or Mobile Number" : "Real 10-digit Mobile Number (1 Number = 1 ID)"}
        placeholderTextColor={theme.subtext}
        value={identifier}
        onChangeText={setIdentifier}
        style={[styles.input, { backgroundColor: theme.card, color: theme.text, borderColor: theme.border }]}
      />

      <TextInput
        placeholder="Password (optional if using OTP on login)"
        placeholderTextColor={theme.subtext}
        secureTextEntry
        value={password}
        onChangeText={setPassword}
        style={[styles.input, { backgroundColor: theme.card, color: theme.text, borderColor: theme.border }]}
      />

      <View style={{ flexDirection: "row", alignItems: "center", marginBottom: 12 }}>
        <TextInput
          placeholder="6-digit OTP"
          placeholderTextColor={theme.subtext}
          keyboardType="numeric"
          value={otp}
          onChangeText={setOtp}
          style={[styles.input, { flex: 1, marginBottom: 0, marginRight: 8, backgroundColor: theme.card, color: theme.text, borderColor: theme.border }]}
        />
        <TouchableOpacity onPress={handleRequestOtp} style={[styles.otpBtn, { backgroundColor: theme.accent }]}>
          <Text style={{ color: "#fff", fontWeight: "700" }}>{otpSent ? "Resend" : "Get OTP"}</Text>
        </TouchableOpacity>
      </View>

      <TouchableOpacity onPress={handleSubmit} style={[styles.submitBtn, { backgroundColor: theme.primary }]}>
        <Text style={styles.submitText}>{mode === "register" ? "Create Account" : "Sign In"}</Text>
      </TouchableOpacity>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, justifyContent: "center", padding: 24 },
  logo: { fontSize: 34, fontWeight: "900", textAlign: "center" },
  sub: { textAlign: "center", marginBottom: 24 },
  tabRow: { flexDirection: "row", justifyContent: "space-around", marginBottom: 20 },
  tab: { paddingVertical: 8, paddingHorizontal: 24 },
  input: { borderWidth: 1, borderRadius: 10, padding: 12, marginBottom: 12 },
  otpBtn: { paddingVertical: 13, paddingHorizontal: 16, borderRadius: 10 },
  submitBtn: { padding: 15, borderRadius: 12, alignItems: "center", marginTop: 8 },
  submitText: { color: "#fff", fontWeight: "800", fontSize: 16 },
});
