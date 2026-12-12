export interface AppTheme {
  mode: "dark" | "light";
  bg: string;
  card: string;
  text: string;
  subtext: string;
  primary: string;
  accent: string;
  blueTick: string;
  border: string;
  danger: string;
  success: string;
}

export const DarkTheme: AppTheme = {
  mode: "dark",
  bg: "#09090B",
  card: "#18181B",
  text: "#FAFAFA",
  subtext: "#A1A1AA",
  primary: "#EC4899",
  accent: "#F59E0B",
  blueTick: "#3B82F6",
  border: "#27272A",
  danger: "#EF4444",
  success: "#10B981",
};

export const LightTheme: AppTheme = {
  mode: "light",
  bg: "#F8FAFC",
  card: "#FFFFFF",
  text: "#0F172A",
  subtext: "#64748B",
  primary: "#DB2777",
  accent: "#D97706",
  blueTick: "#2563EB",
  border: "#E2E8F0",
  danger: "#DC2626",
  success: "#059669",
};
