import AsyncStorage from "@react-native-async-storage/async-storage";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import { NavigationContainer } from "@react-navigation/native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import React, { createContext, useContext, useEffect, useState } from "react";
import { Text, View } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { PhoneAuthModal } from "./src/components/PhoneAuthModal";
import { ChatScreen } from "./src/screens/ChatScreen";
import { ExploreScreen } from "./src/screens/ExploreScreen";
import { HomeFeedScreen } from "./src/screens/HomeFeedScreen";
import { LiveStreamScreen } from "./src/screens/LiveStreamScreen";
import { ModerationAppealScreen } from "./src/screens/ModerationAppealScreen";
import { NotificationsScreen } from "./src/screens/NotificationsScreen";
import { ProfileScreen } from "./src/screens/ProfileScreen";
import { UploadScreen } from "./src/screens/UploadScreen";
import { WalletScreen } from "./src/screens/WalletScreen";
import { AppTheme, DarkTheme, LightTheme } from "./src/theme/theme";

const ThemeContext = createContext<{ theme: AppTheme; toggleTheme: () => void }>({
  theme: DarkTheme,
  toggleTheme: () => {},
});
export const useAppTheme = () => useContext(ThemeContext);

const AuthContext = createContext<{
  isAuthed: boolean;
  openPhoneLogin: () => void;
  logout: () => Promise<void>;
}>({
  isAuthed: false,
  openPhoneLogin: () => {},
  logout: async () => {},
});
export const useAuth = () => useContext(AuthContext);

const Tab = createBottomTabNavigator();
const Stack = createNativeStackNavigator();

function MainTabs() {
  const { theme } = useAppTheme();
  const { isAuthed, openPhoneLogin } = useAuth();

  return (
    <Tab.Navigator
      screenOptions={{
        headerShown: false,
        tabBarStyle: { backgroundColor: theme.card, borderTopColor: theme.border, height: 64 },
        tabBarActiveTintColor: theme.primary,
        tabBarInactiveTintColor: theme.subtext,
      }}
    >
      <Tab.Screen name="Home" component={HomeFeedScreen} options={{ tabBarIcon: () => <Text>🏠</Text> }} />
      <Tab.Screen name="Explore" component={ExploreScreen} options={{ tabBarIcon: () => <Text>🧭</Text> }} />
      <Tab.Screen
        name="Upload"
        component={UploadScreen}
        listeners={{
          tabPress: (e) => {
            if (!isAuthed) {
              e.preventDefault();
              openPhoneLogin();
            }
          },
        }}
        options={{
          tabBarLabel: () => null,
          tabBarIcon: () => (
            <View style={{ backgroundColor: "#EC4899", width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center" }}>
              <Text style={{ color: "#fff", fontSize: 22, fontWeight: "900" }}>+</Text>
            </View>
          ),
        }}
      />
      <Tab.Screen name="Reels" component={HomeFeedScreen} options={{ tabBarIcon: () => <Text>🎬</Text> }} />
      <Tab.Screen name="Profile" component={ProfileScreen} options={{ tabBarIcon: () => <Text>👤</Text> }} />
    </Tab.Navigator>
  );
}

export default function App() {
  const [theme, setTheme] = useState<AppTheme>(DarkTheme);
  const [isAuthed, setIsAuthed] = useState(false);
  const [phoneModalOpen, setPhoneModalOpen] = useState(false);

  useEffect(() => {
    AsyncStorage.getItem("access_token").then((t) => setIsAuthed(!!t));
  }, []);

  const toggleTheme = () => setTheme((prev) => (prev.mode === "dark" ? LightTheme : DarkTheme));
  const logout = async () => {
    // Only clears local JWT tokens; all user reels, wallet coins & profile stay saved in backend
    await AsyncStorage.multiRemove(["access_token", "refresh_token"]);
    setIsAuthed(false);
  };

  return (
    <SafeAreaProvider>
      <ThemeContext.Provider value={{ theme, toggleTheme }}>
        <AuthContext.Provider value={{ isAuthed, openPhoneLogin: () => setPhoneModalOpen(true), logout }}>
          <NavigationContainer>
            <Stack.Navigator screenOptions={{ headerShown: false }}>
              <Stack.Screen name="MainTabs" component={MainTabs} />
              <Stack.Screen name="Wallet" component={WalletScreen} />
              <Stack.Screen name="Chat" component={ChatScreen} />
              <Stack.Screen name="LiveStream" component={LiveStreamScreen} />
              <Stack.Screen name="ModerationAppeal" component={ModerationAppealScreen} />
              <Stack.Screen name="NotificationsModal" component={NotificationsScreen} />
            </Stack.Navigator>
          </NavigationContainer>
          <PhoneAuthModal
            visible={phoneModalOpen}
            onClose={() => setPhoneModalOpen(false)}
            onSuccess={() => setIsAuthed(true)}
          />
        </AuthContext.Provider>
      </ThemeContext.Provider>
    </SafeAreaProvider>
  );
}
