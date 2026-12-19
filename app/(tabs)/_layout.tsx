import { Tabs, Redirect } from "expo-router"
import { SymbolView } from "expo-symbols"
import { useAuth } from "@/lib/auth"
import { ActivityIndicator, View } from "react-native"
import { Colors } from "@/constants/Colors"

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
          borderTopColor: Colors.gray[200],
          height: 60,
          paddingBottom: 8,
          paddingTop: 4,
        },
        tabBarLabelStyle: { fontSize: 11, fontWeight: "600" },
        headerStyle: { backgroundColor: Colors.primary },
        headerTintColor: Colors.white,
        headerTitleStyle: { fontWeight: "700" },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: "डैशबोर्ड",
          tabBarIcon: ({ color }) => (
            <SymbolView name={{ ios: "chart.bar.fill", android: "dashboard", web: "dashboard" }} tintColor={color} size={24} />
          ),
        }}
      />
      <Tabs.Screen
        name="shringar"
        options={{
          title: "श्रृंगार",
          tabBarIcon: ({ color }) => (
            <SymbolView name={{ ios: "sparkles", android: "star", web: "star" }} tintColor={color} size={24} />
          ),
        }}
      />
      <Tabs.Screen
        name="cash-daan"
        options={{
          title: "नकद दान",
          tabBarIcon: ({ color }) => (
            <SymbolView name={{ ios: "indianrupeesign.circle.fill", android: "currency_rupee", web: "currency_rupee" }} tintColor={color} size={24} />
          ),
        }}
      />
      <Tabs.Screen
        name="bookings"
        options={{
          title: "बुकिंग",
          tabBarIcon: ({ color }) => (
            <SymbolView name={{ ios: "calendar.badge.clock", android: "event", web: "event" }} tintColor={color} size={24} />
          ),
        }}
      />
      <Tabs.Screen
        name="settings"
        options={{
          title: "सेटिंग",
          tabBarIcon: ({ color }) => (
            <SymbolView name={{ ios: "gearshape.fill", android: "settings", web: "settings" }} tintColor={color} size={24} />
          ),
        }}
      />
    </Tabs>
  )
}
