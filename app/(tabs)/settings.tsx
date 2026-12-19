import { View, Text, StyleSheet, TouchableOpacity, Alert } from "react-native"
import { Colors } from "@/constants/Colors"
import { useAuth } from "@/lib/auth"
import { APP_NAME, APP_SUBTITLE } from "@/constants/config"

export default function SettingsScreen() {
  const { user, logout } = useAuth()

  const handleLogout = () => {
    Alert.alert("लॉगआउट", "क्या आप लॉगआउट करना चाहते हैं?", [
      { text: "रद्द करें", style: "cancel" },
      { text: "लॉगआउट", style: "destructive", onPress: logout },
    ])
  }

  return (
    <View style={styles.container}>
      <View style={styles.profileCard}>
        <View style={styles.avatar}>
          <Text style={styles.avatarText}>
            {user?.email?.[0]?.toUpperCase() || "U"}
          </Text>
        </View>
        <Text style={styles.email}>{user?.email}</Text>
        <Text style={styles.role}>
          {user?.role === "SUPER_ADMIN" ? "सुपर एडमिन" : "मंदिर एडमिन"}
        </Text>
      </View>

      <View style={styles.infoCard}>
        <Text style={styles.infoLabel}>{APP_SUBTITLE}</Text>
        <Text style={styles.infoValue}>{APP_NAME} v1.0.0</Text>
      </View>

      <TouchableOpacity style={styles.logoutButton} onPress={handleLogout} activeOpacity={0.8}>
        <Text style={styles.logoutText}>लॉगआउट</Text>
      </TouchableOpacity>
    </View>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background, padding: 16 },
  profileCard: {
    backgroundColor: Colors.white, borderRadius: 16, padding: 24,
    alignItems: "center", marginTop: 16,
    shadowColor: "#000", shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06, shadowRadius: 8, elevation: 3,
  },
  avatar: {
    width: 64, height: 64, borderRadius: 32,
    backgroundColor: Colors.primary, alignItems: "center", justifyContent: "center",
    marginBottom: 12,
  },
  avatarText: { fontSize: 28, fontWeight: "700", color: Colors.white },
  email: { fontSize: 16, fontWeight: "600", color: Colors.black },
  role: { fontSize: 13, color: Colors.gray[500], marginTop: 4 },
  infoCard: {
    backgroundColor: Colors.white, borderRadius: 12, padding: 16,
    marginTop: 16, flexDirection: "row", justifyContent: "space-between", alignItems: "center",
  },
  infoLabel: { fontSize: 14, fontWeight: "600", color: Colors.gray[700] },
  infoValue: { fontSize: 13, color: Colors.gray[500] },
  logoutButton: {
    backgroundColor: Colors.danger, borderRadius: 12,
    paddingVertical: 16, alignItems: "center", marginTop: 32,
  },
  logoutText: { color: Colors.white, fontSize: 16, fontWeight: "700" },
})
