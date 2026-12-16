import React from "react";
import { View } from "react-native";
import Svg, { Defs, LinearGradient, Path, Stop } from "react-native-svg";

export type VerificationTier = "none" | "yellow" | "blue" | "ujla_blue" | "red";

const SCALLOP_STAR_PATH =
  "M12 1.2L14.5 2.7L17.4 2.2L18.8 4.8L21.5 5.9L21.3 8.8L23.1 11.1L21.6 13.7L22.2 16.6L19.6 18L18.6 20.8L15.7 20.7L13.5 22.7L11 21.3L8.2 22.1L6.7 19.6L3.9 18.9L3.9 16L1.8 14L3 11.3L2 8.5L4.5 7L5.1 4.1L8 4.1L10.1 2.1L12 1.2Z";

export const BlueTickBadge: React.FC<{
  visible?: boolean;
  tier?: VerificationTier;
  size?: number;
}> = ({ visible, tier, size = 16 }) => {
  const resolvedTier =
    tier && tier !== "none"
      ? tier === "red" || tier === "ujla_blue"
        ? "yellow"
        : tier
      : visible
      ? "blue"
      : "none";

  if (resolvedTier === "none") return null;

  const isBlue = resolvedTier === "blue";
  const gradId = isBlue ? "tixoBlueTickGrad" : "tixoYellowTickGrad";

  return (
    <View style={{ width: size, height: size, marginLeft: 4, alignItems: "center", justifyContent: "center" }}>
      <Svg width={size} height={size} viewBox="0 0 24 24">
        <Defs>
          <LinearGradient id="tixoBlueTickGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <Stop offset="0%" stopColor="#38BDF8" />
            <Stop offset="55%" stopColor="#2563EB" />
            <Stop offset="100%" stopColor="#1D4ED8" />
          </LinearGradient>
          <LinearGradient id="tixoYellowTickGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <Stop offset="0%" stopColor="#FDE047" />
            <Stop offset="55%" stopColor="#FACC15" />
            <Stop offset="100%" stopColor="#CA8A04" />
          </LinearGradient>
        </Defs>
        <Path d={SCALLOP_STAR_PATH} fill={`url(#${gradId})`} />
        <Path
          d="M7.6 12.2L10.6 15.1L16.6 9.1"
          stroke="#FFFFFF"
          strokeWidth={2.5}
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />
      </Svg>
    </View>
  );
};
