import { Tabs, Redirect } from "expo-router"
import { useAuth } from "@/lib/auth"
import { useMode } from "@/lib/mode"
import { ActivityIndicator, View, Platform, Text, TouchableOpacity } from "react-native"
import { Colors } from "@/constants/Colors"

function TabIcon({ label, color }: { label: string; color: any }) {
  return <Text style={{ fontSize: 20, color }}>{label}</Text>
}

export default function TabLayout() {
  const { isLoggedIn, isLoading } = useAuth()
  const { mode, setMode } = useMode()

  if (isLoading) {
    return (
      <View style={{ flex: 1, justifyContent: "center", alignItems: "center", backgroundColor: Colors.background }}>
        <ActivityIndicator size="large" color={Colors.primary} />
      </View>
    )
  }

  if (!isLoggedIn) {
    return <Redirect href="/login" />
  }

  const isSeva = mode === "seva"

  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: isSeva ? Colors.primary : "#1e293b",
        tabBarInactiveTintColor: Colors.gray[400],
        tabBarStyle: {
          backgroundColor: Colors.white,
          borderTopWidth: 0,
          height: Platform.OS === "ios" ? 84 : 64,
          paddingBottom: Platform.OS === "ios" ? 24 : 8,
          paddingTop: 6,
          shadowColor: "rgba(0,0,0,0.08)",
          shadowOffset: { width: 0, height: -2 },
          shadowOpacity: 1,
          shadowRadius: 8,
          elevation: 8,
          display: isSeva ? "flex" : "none",
        },
        tabBarLabelStyle: { fontSize: 10, fontWeight: "600" },
        headerShown: false,
      }}
    >
      {/* Seva Counter Tabs */}
      <Tabs.Screen
        name="index"
        options={{
          title: "नई बुकिंग",
          tabBarIcon: ({ color }) => <TabIcon label="🛒" color={color} />,
          href: isSeva ? "/" : null,
        }}
      />
      <Tabs.Screen
        name="bookings"
        options={{
          title: "बुकिंग इतिहास",
          tabBarIcon: ({ color }) => <TabIcon label="📋" color={color} />,
          href: isSeva ? "/bookings" : null,
        }}
      />
      <Tabs.Screen
        name="dashboard"
        options={{
          title: "डैशबोर्ड",
          tabBarIcon: ({ color }) => <TabIcon label="📊" color={color} />,
          href: isSeva ? "/dashboard" as any : null,
        }}
      />
      <Tabs.Screen
        name="expense"
        options={{
          title: "खर्च प्रबंधन",
          tabBarIcon: ({ color }) => <TabIcon label="💸" color={color} />,
          href: isSeva ? "/expense" as any : null,
        }}
      />

      {/* ERP Screen (shown as full screen when mode=erp) */}
      <Tabs.Screen
        name="more"
        options={{
          title: "मंदिर ERP",
          tabBarIcon: ({ color }) => <TabIcon label="🏛" color={color} />,
          href: !isSeva ? "/more" as any : null,
        }}
      />

      {/* Hidden screens (accessible via navigation, not in tab bar) */}
      <Tabs.Screen name="shringar" options={{ href: null }} />
      <Tabs.Screen name="cash-daan" options={{ href: null }} />
      <Tabs.Screen name="settings" options={{ href: null }} />
    </Tabs>
  )
}
