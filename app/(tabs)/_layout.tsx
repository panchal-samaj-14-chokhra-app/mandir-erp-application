import { Tabs, Redirect } from "expo-router"
import { useAuth } from "@/lib/auth"
import { ActivityIndicator, View, Platform, Text } from "react-native"
import { Colors } from "@/constants/Colors"

function TabIcon({ icon, color, badge }: { icon: string; color: string; badge?: number }) {
  return (
    <View style={{ alignItems: "center", justifyContent: "center" }}>
      <Text style={{ fontSize: 22, color }}>{icon}</Text>
      {badge ? (
        <View style={{ position: "absolute", top: -4, right: -10, backgroundColor: Colors.primary, borderRadius: 8, minWidth: 16, height: 16, alignItems: "center", justifyContent: "center", paddingHorizontal: 3 }}>
          <Text style={{ fontSize: 9, fontWeight: "800", color: "#fff" }}>{badge}</Text>
        </View>
      ) : null}
    </View>
  )
}

export default function TabLayout() {
  const { isLoggedIn, isLoading } = useAuth()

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

  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: Colors.primary,
        tabBarInactiveTintColor: Colors.gray[400],
        tabBarStyle: {
          backgroundColor: Colors.white,
          borderTopWidth: 0,
          height: Platform.OS === "ios" ? 88 : 68,
          paddingBottom: Platform.OS === "ios" ? 28 : 10,
          paddingTop: 8,
          shadowColor: Colors.shadow.elevated,
          shadowOffset: { width: 0, height: -4 },
          shadowOpacity: 1,
          shadowRadius: 12,
          elevation: 12,
        },
        tabBarLabelStyle: { fontSize: 11, fontWeight: "700" },
        headerShown: false,
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: "सेवा काउंटर",
          tabBarIcon: ({ color }) => <TabIcon icon="🛒" color={color} />,
        }}
      />
      <Tabs.Screen
        name="dashboard"
        options={{
          title: "डैशबोर्ड",
          tabBarIcon: ({ color }) => <TabIcon icon="📊" color={color} />,
        }}
      />
      <Tabs.Screen
        name="shringar"
        options={{
          title: "श्रृंगार",
          tabBarIcon: ({ color }) => <TabIcon icon="✨" color={color} />,
        }}
      />
      <Tabs.Screen
        name="cash-daan"
        options={{
          title: "नकद दान",
          tabBarIcon: ({ color }) => <TabIcon icon="💰" color={color} />,
        }}
      />
      <Tabs.Screen
        name="bookings"
        options={{
          title: "बुकिंग",
          tabBarIcon: ({ color }) => <TabIcon icon="📋" color={color} />,
        }}
      />
      <Tabs.Screen
        name="more"
        options={{
          title: "और मॉड्यूल",
          tabBarIcon: ({ color }) => <TabIcon icon="⚙️" color={color} />,
        }}
      />
      <Tabs.Screen
        name="settings"
        options={{ href: null }}
      />
    </Tabs>
  )
}
