import AsyncStorage from "@react-native-async-storage/async-storage";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import { NavigationContainer } from "@react-navigation/native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import React, { createContext, useContext, useEffect, useState } from "react";
import { PermissionsAndroid, Platform, View } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { PhoneAuthModal } from "./src/components/PhoneAuthModal";
import { TixoIcon } from "./src/components/TixoIcon";
import { ChatScreen } from "./src/screens/ChatScreen";
import { ExploreScreen } from "./src/screens/ExploreScreen";
import { HomeFeedScreen } from "./src/screens/HomeFeedScreen";
import { HomeWithStoriesScreen } from "./src/screens/HomeWithStoriesScreen";
import { LiveStreamScreen } from "./src/screens/LiveStreamScreen";
import { ModerationAppealScreen } from "./src/screens/ModerationAppealScreen";
import { NotificationsScreen } from "./src/screens/NotificationsScreen";
import { ProfileScreen } from "./src/screens/ProfileScreen";
import { UploadScreen } from "./src/screens/UploadScreen";
import { WalletScreen } from "./src/screens/WalletScreen";
import { AppTheme, DarkTheme, LightTheme } from "./src/theme/theme";

const ThemeContext = createContext<{ theme: AppTheme; toggleTheme: () => void }>({
  theme: LightTheme,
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

  return (
    <Tab.Navigator
      screenOptions={{
        headerShown: false,
        tabBarShowLabel: false,
        tabBarStyle: {
          backgroundColor: theme.card,
          borderTopColor: theme.border,
          height: 62,
          paddingBottom: 6,
          paddingTop: 6,
        },
        tabBarActiveTintColor: theme.text,
        tabBarInactiveTintColor: theme.subtext,
      }}
    >
      <Tab.Screen
        name="Home"
        component={HomeWithStoriesScreen}
        options={{
          tabBarIcon: ({ color, focused }) => (
            <View style={{ paddingHorizontal: 14, paddingVertical: 6, borderRadius: 18, backgroundColor: focused ? "rgba(236,72,153,0.14)" : "transparent" }}>
              <TixoIcon name="home" size={23} color={focused ? theme.primary : color} />
            </View>
          ),
        }}
      />
      <Tab.Screen
        name="Reels"
        component={HomeFeedScreen}
        options={{
          tabBarIcon: ({ color, focused }) => (
            <TixoIcon name="reels" size={23} color={focused ? theme.primary : color} />
          ),
        }}
      />
      <Tab.Screen
        name="Messages"
        component={ChatScreen}
        options={{
          tabBarIcon: ({ color, focused }) => (
            <TixoIcon name="message" size={22} color={focused ? theme.primary : color} />
          ),
        }}
      />
      <Tab.Screen
        name="Explore"
        component={ExploreScreen}
        options={{
          tabBarIcon: ({ color, focused }) => (
            <TixoIcon name="search" size={23} color={focused ? theme.primary : color} />
          ),
        }}
      />
      <Tab.Screen
        name="Profile"
        component={ProfileScreen}
        options={{
          tabBarIcon: ({ color, focused }) => (
            <View>
              <TixoIcon name="profile" size={23} color={focused ? theme.primary : color} />
              <View style={{ position: "absolute", right: -2, bottom: -1, width: 8, height: 8, borderRadius: 4, backgroundColor: "#EF4444" }} />
            </View>
          ),
        }}
      />
    </Tab.Navigator>
  );
}

export default function App() {

  useEffect(() => {
    const requestAllAppPermissions = async () => {
      if (Platform.OS !== "android") return;
      try {
        const perms: any[] = [
          PermissionsAndroid.PERMISSIONS.CAMERA,
          PermissionsAndroid.PERMISSIONS.RECORD_AUDIO,
          PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
          PermissionsAndroid.PERMISSIONS.ACCESS_COARSE_LOCATION,
        ];
        if (Number(Platform.Version) >= 33) {
          if (PermissionsAndroid.PERMISSIONS.READ_MEDIA_VIDEO) perms.push(PermissionsAndroid.PERMISSIONS.READ_MEDIA_VIDEO);
          if (PermissionsAndroid.PERMISSIONS.READ_MEDIA_IMAGES) perms.push(PermissionsAndroid.PERMISSIONS.READ_MEDIA_IMAGES);
          if (PermissionsAndroid.PERMISSIONS.READ_MEDIA_AUDIO) perms.push(PermissionsAndroid.PERMISSIONS.READ_MEDIA_AUDIO);
          if (PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS) perms.push(PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS);
        } else {
          if (PermissionsAndroid.PERMISSIONS.READ_EXTERNAL_STORAGE) perms.push(PermissionsAndroid.PERMISSIONS.READ_EXTERNAL_STORAGE);
          if (PermissionsAndroid.PERMISSIONS.WRITE_EXTERNAL_STORAGE) perms.push(PermissionsAndroid.PERMISSIONS.WRITE_EXTERNAL_STORAGE);
        }
        await PermissionsAndroid.requestMultiple(perms);
      } catch {
        // ignore permission prompt errors
      }
    };
    requestAllAppPermissions();
  }, []);

  const [theme, setTheme] = useState<AppTheme>(LightTheme);
  const [isAuthed, setIsAuthed] = useState(false);
  const [phoneModalOpen, setPhoneModalOpen] = useState(false);

  useEffect(() => {
    AsyncStorage.multiGet(["access_token", "refresh_token"]).then((pairs) => {
      const hasAccess = !!pairs[0]?.[1];
      const hasRefresh = !!pairs[1]?.[1];
      setIsAuthed(hasAccess || hasRefresh);
    });
    AsyncStorage.getItem("tixo_theme").then((saved) => {
      if (saved === "dark") setTheme(DarkTheme);
    });
  }, []);

  const toggleTheme = () =>
    setTheme((prev) => {
      const next = prev.mode === "dark" ? LightTheme : DarkTheme;
      AsyncStorage.setItem("tixo_theme", next.mode).catch(() => {});
      return next;
    });
  const logout = async () => {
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
              <Stack.Screen name="Upload" component={UploadScreen} />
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
