import React from "react";
import { StyleSheet, Text, View } from "react-native";

export type VerificationTier = "none" | "ujla_blue" | "red" | "blue";

export const BlueTickBadge: React.FC<{
  visible?: boolean;
  tier?: VerificationTier;
  size?: number;
}> = ({ visible, tier, size = 16 }) => {
  const resolvedTier: VerificationTier = tier || (visible ? "blue" : "none");
  if (resolvedTier === "none") return null;

  const palette = {
    ujla_blue: { bg: "#E0F2FE", border: "#38BDF8", check: "#0284C7" }, // 1K+ Ujla Blue Tick
    red: { bg: "#EF4444", border: "#EF4444", check: "#FFFFFF" }, // 5K+ Red Tick
    blue: { bg: "#3B82F6", border: "#3B82F6", check: "#FFFFFF" }, // 10K+ Blue Tick
  }[resolvedTier];

  return (
    <View
      style={[
        styles.badge,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: palette.bg,
          borderColor: palette.border,
          borderWidth: 1,
        },
      ]}
    >
      <Text style={[styles.check, { fontSize: size * 0.62, color: palette.check }]}>✓</Text>
    </View>
  );
};

const styles = StyleSheet.create({
  badge: {
    alignItems: "center",
    justifyContent: "center",
    marginLeft: 5,
  },
  check: {
    fontWeight: "900",
  },
});
