import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Dimensions, Alert, StatusBar } from "react-native"
import { LinearGradient } from "expo-linear-gradient"
import { Colors } from "@/constants/Colors"
import { useMode } from "@/lib/mode"
import { useAuth } from "@/lib/auth"
import { router } from "expo-router"

const { width } = Dimensions.get("window")
const CARD_W = (width - 48 - 12) / 2

type Module = { label: string; status: "live" | "soon" }
type ModuleGroup = { title: string; modules: Module[] }

const ERP_MODULES: ModuleGroup[] = [
  {
    title: "डैशबोर्ड 360°",
    modules: [
      { label: "डैशबोर्ड 360°", status: "live" },
    ],
  },
  {
    title: "बुकिंग एक्टिविटी",
    modules: [
      { label: "बुकिंग एक्टिविटी", status: "live" },
    ],
  },
  {
    title: "दान प्रबंधन",
    modules: [
      { label: "नकद दान", status: "soon" },
      { label: "दान पेटी", status: "soon" },
      { label: "ऑनलाइन दान", status: "soon" },
      { label: "वस्तु दान", status: "soon" },
    ],
  },
  {
    title: "मंदिर सेवाएं",
    modules: [
      { label: "पूजा एवं अनुष्ठान", status: "soon" },
      { label: "श्रृंगार बुकिंग", status: "soon" },
    ],
  },
  {
    title: "व्यय प्रबंधन",
    modules: [
      { label: "खर्च इतिहास", status: "soon" },
      { label: "लंबित अनुमोदन", status: "soon" },
      { label: "वाउचर", status: "soon" },
    ],
  },
  {
    title: "लेखा-जोखा",
    modules: [
      { label: "खाता बही", status: "soon" },
      { label: "रोकड़ बही", status: "soon" },
      { label: "बैंक खाते", status: "soon" },
      { label: "ऑनलाइन भुगतान", status: "soon" },
      { label: "POS भुगतान", status: "soon" },
      { label: "सेटलमेंट", status: "soon" },
    ],
  },
  {
    title: "Inventory & Assets",
    modules: [
      { label: "Inventory", status: "soon" },
      { label: "Barcode", status: "soon" },
      { label: "Assets", status: "soon" },
      { label: "Documents", status: "soon" },
    ],
  },
  {
    title: "दर्शन",
    modules: [
      { label: "लाइव दर्शन", status: "soon" },
      { label: "आज के दर्शन", status: "soon" },
    ],
  },
  {
    title: "संचार",
    modules: [
      { label: "ब्लॉग", status: "soon" },
      { label: "प्रेस विज्ञप्ति", status: "soon" },
      { label: "कार्यक्रम", status: "soon" },
      { label: "त्योहार", status: "soon" },
      { label: "आरती एवं स्तुति", status: "soon" },
      { label: "गैलरी", status: "soon" },
      { label: "विशिष्ट अतिथि", status: "soon" },
    ],
  },
  {
    title: "जन सम्पर्क",
    modules: [
      { label: "आदेश पुस्तिका", status: "soon" },
      { label: "शिकायत निवारण", status: "soon" },
      { label: "भक्तों के अनुभव", status: "soon" },
      { label: "सदस्य / ईमेल", status: "soon" },
    ],
  },
  {
    title: "भक्त एवं कार्यकर्ता",
    modules: [
      { label: "भक्त सूची", status: "soon" },
      { label: "कार्यकर्ता / कर्मचारी", status: "soon" },
    ],
  },
  {
    title: "Reports & Control",
    modules: [
      { label: "Reports & Analytics", status: "soon" },
      { label: "Audit Logs", status: "soon" },
      { label: "Notifications", status: "soon" },
    ],
  },
  {
    title: "वेबसाइट एवं सिस्टम",
    modules: [
      { label: "वेबसाइट प्रबंधन", status: "soon" },
      { label: "सिस्टम सेटिंग", status: "soon" },
    ],
  },
]

function ModuleItem({ mod }: { mod: Module }) {
  const isLive = mod.status === "live"
  return (
    <TouchableOpacity
      style={[s.modItem, !isLive && s.modItemDimmed]}
      activeOpacity={isLive ? 0.7 : 1}
    >
      <View style={[s.modDot, isLive ? s.modDotLive : s.modDotSoon]} />
      <Text style={[s.modLabel, !isLive && s.modLabelDimmed]} numberOfLines={1}>{mod.label}</Text>
      {!isLive && <Text style={s.soonTag}>Soon</Text>}
    </TouchableOpacity>
  )
}

export default function ERPScreen() {
  const { setMode } = useMode()
  const { user, logout } = useAuth()

  const liveCount = ERP_MODULES.reduce((s, g) => s + g.modules.filter(m => m.status === "live").length, 0)
  const totalCount = ERP_MODULES.reduce((s, g) => s + g.modules.length, 0)

  return (
    <View style={s.root}>
      {/* Header */}
      <LinearGradient colors={["#1e293b", "#334155"]} style={s.header} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }}>
        <View>
          <Text style={s.headerTitle}>मंदिर ERP</Text>
          <Text style={s.headerSub}>श्री त्रिपुरा सुंदरी मंदिर</Text>
        </View>
        <TouchableOpacity style={s.switchBtn} onPress={() => { setMode("seva"); router.replace("/" as any) }} activeOpacity={0.8}>
          <Text style={s.switchBtnText}>सेवा काउंटर</Text>
        </TouchableOpacity>
      </LinearGradient>

      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingBottom: 100 }}>
        {/* Stats */}
        <View style={s.statsRow}>
          <View style={s.statCard}>
            <Text style={s.statNum}>{liveCount}</Text>
            <Text style={s.statLabel}>Live</Text>
          </View>
          <View style={[s.statCard, { backgroundColor: "#FFF7ED" }]}>
            <Text style={[s.statNum, { color: Colors.primary }]}>{totalCount - liveCount}</Text>
            <Text style={[s.statLabel, { color: Colors.primary }]}>Coming</Text>
          </View>
          <View style={[s.statCard, { backgroundColor: "#F0F4FF" }]}>
            <Text style={[s.statNum, { color: "#3b82f6" }]}>{totalCount}</Text>
            <Text style={[s.statLabel, { color: "#3b82f6" }]}>Total</Text>
          </View>
        </View>

        {/* Module Groups */}
        {ERP_MODULES.map((group, gi) => (
          <View key={gi} style={s.groupWrap}>
            <View style={s.groupHeader}>
              <Text style={s.groupTitle}>{group.title}</Text>
              <Text style={s.groupCount}>{group.modules.filter(m => m.status === "live").length}/{group.modules.length}</Text>
            </View>
            {group.modules.map((mod, mi) => (
              <ModuleItem key={mi} mod={mod} />
            ))}
          </View>
        ))}

        {/* Profile Section */}
        <View style={s.profileSection}>
          <View style={s.profileCard}>
            <View style={s.profileAvatar}>
              <Text style={s.profileAvatarText}>{user?.email?.[0]?.toUpperCase() || "U"}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={s.profileEmail} numberOfLines={1}>{user?.email}</Text>
              <Text style={s.profileRole}>{user?.role === "SUPER_ADMIN" ? "सुपर एडमिन" : "मंदिर एडमिन"}</Text>
            </View>
            <TouchableOpacity
              style={s.logoutBtn}
              onPress={() => Alert.alert("लॉगआउट", "क्या आप लॉगआउट करना चाहते हैं?", [
                { text: "रद्द करें", style: "cancel" },
                { text: "लॉगआउट", style: "destructive", onPress: logout },
              ])}
            >
              <Text style={s.logoutBtnText}>Logout</Text>
            </TouchableOpacity>
          </View>
        </View>
      </ScrollView>
    </View>
  )
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#F8FAFC" },

  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 16, paddingTop: (StatusBar.currentHeight || 44) + 6, paddingBottom: 16 },
  headerTitle: { fontSize: 18, fontWeight: "800", color: "#fff" },
  headerSub: { fontSize: 11, color: "rgba(255,255,255,0.6)", marginTop: 2 },
  switchBtn: { backgroundColor: Colors.primary, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 10 },
  switchBtnText: { fontSize: 12, fontWeight: "700", color: "#fff" },

  statsRow: { flexDirection: "row", paddingHorizontal: 16, paddingTop: 16, gap: 10 },
  statCard: { flex: 1, backgroundColor: "#F0FDF4", borderRadius: 12, padding: 14, alignItems: "center" },
  statNum: { fontSize: 22, fontWeight: "800", color: "#16a34a" },
  statLabel: { fontSize: 11, fontWeight: "600", color: "#16a34a", marginTop: 2 },

  groupWrap: { marginTop: 20, paddingHorizontal: 16 },
  groupHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 8 },
  groupTitle: { fontSize: 14, fontWeight: "700", color: "#1e293b" },
  groupCount: { fontSize: 11, fontWeight: "600", color: Colors.gray[400], backgroundColor: "#F1F5F9", paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 },

  modItem: { flexDirection: "row", alignItems: "center", backgroundColor: "#fff", borderRadius: 10, paddingHorizontal: 14, paddingVertical: 13, marginBottom: 6, borderWidth: 1, borderColor: "#F1F5F9" },
  modItemDimmed: { opacity: 0.5 },
  modDot: { width: 8, height: 8, borderRadius: 4, marginRight: 12 },
  modDotLive: { backgroundColor: "#16a34a" },
  modDotSoon: { backgroundColor: "#d1d5db" },
  modLabel: { fontSize: 14, fontWeight: "500", color: "#1e293b", flex: 1 },
  modLabelDimmed: { color: "#94a3b8" },
  soonTag: { fontSize: 10, fontWeight: "600", color: "#94a3b8", backgroundColor: "#F1F5F9", paddingHorizontal: 8, paddingVertical: 2, borderRadius: 4 },

  profileSection: { marginTop: 30, paddingHorizontal: 16 },
  profileCard: { flexDirection: "row", alignItems: "center", backgroundColor: "#fff", borderRadius: 14, padding: 16, borderWidth: 1, borderColor: "#F1F5F9", gap: 12 },
  profileAvatar: { width: 44, height: 44, borderRadius: 22, backgroundColor: "#1e293b", alignItems: "center", justifyContent: "center" },
  profileAvatarText: { fontSize: 18, fontWeight: "800", color: "#fff" },
  profileEmail: { fontSize: 13, fontWeight: "600", color: "#1e293b" },
  profileRole: { fontSize: 11, color: "#94a3b8", marginTop: 2 },
  logoutBtn: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 8, backgroundColor: "#FEE2E2" },
  logoutBtnText: { fontSize: 12, fontWeight: "600", color: "#DC2626" },
})
