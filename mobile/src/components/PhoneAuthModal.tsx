import AsyncStorage from "@react-native-async-storage/async-storage";
import React, { useState } from "react";
import { Alert, Image, Modal, StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";
import { api } from "../services/api";

interface Props {
  visible: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

export const PhoneAuthModal: React.FC<Props> = ({ visible, onClose, onSuccess }) => {
  const [phone, setPhone] = useState("");
  const [otp, setOtp] = useState("");
  const [otpSent, setOtpSent] = useState(false);

  const sendOtp = async () => {
    if (phone.trim().length < 10) return Alert.alert("Invalid Number", "Enter your 10-digit mobile number.");
    try {
      const res = await api.requestOtp(phone.trim(), "login");
      setOtpSent(true);
      Alert.alert("OTP Sent", res.data.debug_otp ? `OTP: ${res.data.debug_otp}` : "Check your SMS.");
    } catch (e: any) {
      Alert.alert("Error", e.response?.data?.detail || "Failed to send OTP");
    }
  };

  const verify = async () => {
    if (!otp.trim()) return Alert.alert("Enter OTP", "Please enter the 6-digit OTP.");
    try {
      const res = await api.phoneQuickAuth(phone.trim(), otp.trim());
      await AsyncStorage.setItem("access_token", res.data.tokens.access);
      await AsyncStorage.setItem("refresh_token", res.data.tokens.refresh);
      onSuccess();
      onClose();
    } catch (e: any) {
      Alert.alert("Login Failed", e.response?.data?.detail || "Invalid OTP");
    }
  };

  return (
    <Modal visible={visible} transparent animationType="slide">
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <Image source={require("../../assets/tixo_logo.png")} style={{ width: 52, height: 52, borderRadius: 12, marginBottom: 8 }} />
          <Text style={styles.title}>Login to Tixo</Text>
          <Text style={styles.sub}>
            Bina login ke aap Reels dekh sakte hain. Like, Comment, Follow ya Gift karne ke liye apna number verify karein.
          </Text>

          <View style={styles.row}>
            <TextInput
              keyboardType="phone-pad"
              placeholder="Mobile Number (e.g. 9876543210)"
              placeholderTextColor="#94a3b8"
              value={phone}
              onChangeText={setPhone}
              style={[styles.input, { flex: 1, marginRight: 8, marginBottom: 0 }]}
            />
            <TouchableOpacity onPress={sendOtp} style={styles.otpBtn}>
              <Text style={styles.btnText}>{otpSent ? "Resend" : "Get OTP"}</Text>
            </TouchableOpacity>
          </View>

          <TextInput
            keyboardType="numeric"
            placeholder="6-digit OTP"
            placeholderTextColor="#94a3b8"
            value={otp}
            onChangeText={setOtp}
            style={[styles.input, { marginTop: 12 }]}
          />

          <View style={{ flexDirection: "row", justifyContent: "space-between", marginTop: 6 }}>
            <TouchableOpacity onPress={onClose} style={[styles.actionBtn, { backgroundColor: "#334155" }]}>
              <Text style={styles.btnText}>Cancel</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={verify} style={[styles.actionBtn, { backgroundColor: "#EC4899" }]}>
              <Text style={styles.btnText}>Verify & Save Login</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.75)", justifyContent: "flex-end" },
  card: { backgroundColor: "#18181B", padding: 20, borderTopLeftRadius: 20, borderTopRightRadius: 20 },
  title: { color: "#fff", fontSize: 18, fontWeight: "800", marginBottom: 6 },
  sub: { color: "#cbd5e1", fontSize: 13, marginBottom: 14 },
  row: { flexDirection: "row", alignItems: "center" },
  input: { backgroundColor: "#27272A", color: "#fff", padding: 12, borderRadius: 10, marginBottom: 10 },
  otpBtn: { backgroundColor: "#F59E0B", paddingVertical: 13, paddingHorizontal: 14, borderRadius: 10 },
  actionBtn: { paddingVertical: 12, paddingHorizontal: 18, borderRadius: 10 },
  btnText: { color: "#fff", fontWeight: "700" },
});
