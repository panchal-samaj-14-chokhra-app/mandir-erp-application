import { View, Text, StyleSheet, TouchableOpacity, Alert, ScrollView } from "react-native"
import { LinearGradient } from "expo-linear-gradient"
import { Colors } from "@/constants/Colors"
import { useAuth } from "@/lib/auth"
import { APP_NAME, APP_SUBTITLE } from "@/constants/config"

function SettingRow({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.settingRow}>
      <Text style={styles.settingLabel}>{label}</Text>
      <Text style={styles.settingValue}>{value}</Text>
    </View>
  )
}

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
      <LinearGradient colors={[Colors.gradient.start, Colors.gradient.end]} style={styles.header}>
        <Text style={styles.headerTitle}>सेटिंग</Text>
      </LinearGradient>

      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 16 }}>
        <View style={styles.profileCard}>
          <LinearGradient colors={[Colors.gradient.start, Colors.gradient.end]} style={styles.avatar}>
            <Text style={styles.avatarText}>
              {user?.email?.[0]?.toUpperCase() || "U"}
            </Text>
          </LinearGradient>
          <Text style={styles.email}>{user?.email}</Text>
          <View style={styles.roleBadge}>
            <Text style={styles.roleText}>
              {user?.role === "SUPER_ADMIN" ? "सुपर एडमिन" : "मंदिर एडमिन"}
            </Text>
          </View>
        </View>

        <View style={styles.infoCard}>
          <SettingRow label="मंदिर" value={APP_SUBTITLE} />
          <SettingRow label="ऐप" value={APP_NAME} />
          <SettingRow label="वर्शन" value="1.0.0" />
        </View>

        <TouchableOpacity style={styles.logoutButton} onPress={handleLogout} activeOpacity={0.8}>
          <Text style={styles.logoutText}>लॉगआउट</Text>
        </TouchableOpacity>

        <Text style={styles.footerText}>केवल अधिकृत प्रशासकों के लिए</Text>
      </ScrollView>
    </View>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  header: { paddingHorizontal: 20, paddingTop: 14, paddingBottom: 20, borderBottomLeftRadius: 28, borderBottomRightRadius: 28 },
  headerTitle: { fontSize: 22, fontWeight: "800", color: Colors.white },
  profileCard: {
    backgroundColor: Colors.white, borderRadius: 24, padding: 28, alignItems: "center", marginBottom: 16,
    shadowColor: Colors.shadow.card, shadowOffset: { width: 0, height: 4 }, shadowOpacity: 1, shadowRadius: 12, elevation: 3,
  },
  avatar: {
    width: 72, height: 72, borderRadius: 36, alignItems: "center", justifyContent: "center", marginBottom: 16,
    shadowColor: Colors.shadow.primary, shadowOffset: { width: 0, height: 4 }, shadowOpacity: 1, shadowRadius: 12, elevation: 4,
  },
  avatarText: { fontSize: 32, fontWeight: "800", color: Colors.white },
  email: { fontSize: 16, fontWeight: "700", color: Colors.black },
  roleBadge: { backgroundColor: Colors.card.orange, paddingHorizontal: 14, paddingVertical: 6, borderRadius: 12, marginTop: 8 },
  roleText: { fontSize: 13, fontWeight: "700", color: Colors.primary },
  infoCard: {
    backgroundColor: Colors.white, borderRadius: 20, overflow: "hidden", marginBottom: 16,
    shadowColor: Colors.shadow.elevated, shadowOffset: { width: 0, height: 2 }, shadowOpacity: 1, shadowRadius: 8, elevation: 2,
  },
  settingRow: {
    flexDirection: "row", justifyContent: "space-between", alignItems: "center",
    paddingHorizontal: 20, paddingVertical: 16,
    borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: Colors.gray[100],
  },
  settingLabel: { fontSize: 15, fontWeight: "600", color: Colors.black },
  settingValue: { fontSize: 14, color: Colors.gray[500] },
  logoutButton: {
    backgroundColor: Colors.danger, borderRadius: 16,
    paddingVertical: 16, alignItems: "center",
    shadowColor: "rgba(239,68,68,0.3)", shadowOffset: { width: 0, height: 4 }, shadowOpacity: 1, shadowRadius: 12, elevation: 4,
  },
  logoutText: { color: Colors.white, fontSize: 16, fontWeight: "700" },
  footerText: { textAlign: "center", fontSize: 12, color: Colors.gray[400], marginTop: 24 },
})
