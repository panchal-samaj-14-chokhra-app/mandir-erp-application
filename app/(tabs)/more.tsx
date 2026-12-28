import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Dimensions } from "react-native"
import { router } from "expo-router"
import { Colors } from "@/constants/Colors"

const { width } = Dimensions.get("window")
const CARD_W = (width - 48 - 24) / 3

type Module = {
  icon: string
  label: string
  route?: string
  status: "live" | "coming"
  bg: string
}

type ModuleGroup = {
  title: string
  icon: string
  modules: Module[]
}

const moduleGroups: ModuleGroup[] = [
  {
    title: "काउंटर ऑपरेशन",
    icon: "🛒",
    modules: [
      { icon: "🛒", label: "सेवा काउंटर", route: "/(tabs)", status: "live", bg: Colors.card.orange },
      { icon: "✨", label: "श्रृंगार बुकिंग", route: "/(tabs)/shringar", status: "coming", bg: Colors.card.purple },
      { icon: "💰", label: "नकद दान", route: "/(tabs)/cash-daan", status: "coming", bg: Colors.card.green },
      { icon: "🎁", label: "वस्तु दान", status: "coming", bg: Colors.card.amber },
    ],
  },
  {
    title: "दान प्रबंधन",
    icon: "🤲",
    modules: [
      { icon: "💵", label: "नकद दान", status: "coming", bg: Colors.card.green },
      { icon: "📦", label: "दान पेटी", status: "coming", bg: Colors.card.amber },
      { icon: "🌐", label: "ऑनलाइन दान", status: "coming", bg: Colors.card.blue },
      { icon: "🎁", label: "वस्तु दान", status: "coming", bg: Colors.card.purple },
    ],
  },
  {
    title: "वित्तीय प्रबंधन",
    icon: "💹",
    modules: [
      { icon: "📊", label: "डैशबोर्ड 360°", route: "/(tabs)/dashboard", status: "live", bg: Colors.card.blue },
      { icon: "💸", label: "खर्च प्रबंधन", status: "coming", bg: Colors.card.rose },
      { icon: "✅", label: "लंबित अनुमोदन", status: "coming", bg: Colors.card.amber },
      { icon: "🎫", label: "वाउचर", status: "coming", bg: Colors.card.green },
      { icon: "📒", label: "खाता बही", status: "coming", bg: Colors.card.orange },
      { icon: "💵", label: "रोकड़ बही", status: "coming", bg: Colors.card.blue },
      { icon: "🏦", label: "बैंक खाते", status: "coming", bg: Colors.card.purple },
      { icon: "💳", label: "ऑनलाइन भुगतान", status: "coming", bg: Colors.card.green },
      { icon: "🖥️", label: "POS भुगतान", status: "coming", bg: Colors.card.amber },
      { icon: "🔄", label: "सेटलमेंट", status: "coming", bg: Colors.card.rose },
    ],
  },
  {
    title: "बुकिंग व सेवाएं",
    icon: "📋",
    modules: [
      { icon: "📋", label: "बुकिंग एक्टिविटी", route: "/(tabs)/bookings", status: "coming", bg: Colors.card.blue },
      { icon: "🛍️", label: "पूजा एवं अनुष्ठान", status: "coming", bg: Colors.card.orange },
      { icon: "✨", label: "श्रृंगार बुकिंग", status: "coming", bg: Colors.card.purple },
    ],
  },
  {
    title: "इन्वेंटरी व सम्पत्ति",
    icon: "📦",
    modules: [
      { icon: "📦", label: "इन्वेंटरी", status: "coming", bg: Colors.card.green },
      { icon: "📊", label: "बारकोड", status: "coming", bg: Colors.card.amber },
      { icon: "🏢", label: "सम्पत्ति प्रबंधन", status: "coming", bg: Colors.card.blue },
      { icon: "📄", label: "दस्तावेज़ रजिस्टर", status: "coming", bg: Colors.card.purple },
    ],
  },
  {
    title: "मंदिर वेबसाइट",
    icon: "🌐",
    modules: [
      { icon: "📺", label: "लाइव दर्शन", status: "coming", bg: Colors.card.rose },
      { icon: "📸", label: "आज के दर्शन", status: "coming", bg: Colors.card.amber },
      { icon: "✍️", label: "ब्लॉग", status: "coming", bg: Colors.card.blue },
      { icon: "📰", label: "प्रेस विज्ञप्ति", status: "coming", bg: Colors.card.green },
      { icon: "📅", label: "कार्यक्रम", status: "coming", bg: Colors.card.orange },
      { icon: "🎉", label: "त्योहार", status: "coming", bg: Colors.card.purple },
      { icon: "📖", label: "आरती एवं स्तुति", status: "coming", bg: Colors.card.amber },
      { icon: "🖼️", label: "गैलरी", status: "coming", bg: Colors.card.rose },
    ],
  },
  {
    title: "प्रशासन",
    icon: "👥",
    modules: [
      { icon: "🔔", label: "नोटिफ़िकेशन", status: "coming", bg: Colors.card.amber },
      { icon: "🙏", label: "भक्त सूची", status: "coming", bg: Colors.card.orange },
      { icon: "👷", label: "कार्यकर्ता रजिस्टर", status: "coming", bg: Colors.card.blue },
      { icon: "🔑", label: "भूमिका प्रबंधन", status: "coming", bg: Colors.card.purple },
      { icon: "📊", label: "रिपोर्ट", status: "coming", bg: Colors.card.green },
      { icon: "🔍", label: "ऑडिट लॉग", status: "coming", bg: Colors.card.rose },
      { icon: "⚙️", label: "सेटिंग", route: "/(tabs)/settings", status: "live", bg: Colors.card.amber },
    ],
  },
]

function ModuleCard({ mod }: { mod: Module }) {
  const isLive = mod.status === "live"
  return (
    <TouchableOpacity
      style={[s.modCard, !isLive && s.modCardDisabled]}
      activeOpacity={isLive ? 0.7 : 1}
      onPress={() => { if (isLive && mod.route) router.push(mod.route as any) }}
    >
      <View style={[s.modIconCircle, { backgroundColor: mod.bg }]}>
        <Text style={s.modIcon}>{mod.icon}</Text>
      </View>
      <Text style={[s.modLabel, !isLive && s.modLabelDisabled]} numberOfLines={2}>{mod.label}</Text>
      {isLive ? (
        <View style={s.liveBadge}><Text style={s.liveBadgeText}>LIVE</Text></View>
      ) : (
        <View style={s.comingBadge}><Text style={s.comingBadgeText}>Coming Soon</Text></View>
      )}
    </TouchableOpacity>
  )
}

export default function MoreScreen() {
  const liveCount = moduleGroups.reduce((sum, g) => sum + g.modules.filter(m => m.status === "live").length, 0)
  const totalCount = moduleGroups.reduce((sum, g) => sum + g.modules.length, 0)

  return (
    <View style={s.root}>
      {/* Header */}
      <View style={s.header}>
        <Text style={s.headerTitle}>सभी मॉड्यूल</Text>
        <View style={s.statsRow}>
          <View style={s.statBadge}>
            <View style={s.statDot} />
            <Text style={s.statText}>{liveCount} Live</Text>
          </View>
          <View style={[s.statBadge, { backgroundColor: "#FFF3E0" }]}>
            <View style={[s.statDot, { backgroundColor: "#FF9800" }]} />
            <Text style={[s.statText, { color: "#FF9800" }]}>{totalCount - liveCount} Coming</Text>
          </View>
        </View>
      </View>

      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingBottom: 30 }}>
        {moduleGroups.map((group, gi) => (
          <View key={gi} style={s.groupWrap}>
            <View style={s.groupHeader}>
              <Text style={s.groupIcon}>{group.icon}</Text>
              <Text style={s.groupTitle}>{group.title}</Text>
              <Text style={s.groupCount}>
                {group.modules.filter(m => m.status === "live").length}/{group.modules.length}
              </Text>
            </View>
            <View style={s.modGrid}>
              {group.modules.map((mod, mi) => (
                <ModuleCard key={mi} mod={mod} />
              ))}
            </View>
          </View>
        ))}
      </ScrollView>
    </View>
  )
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#F5F5F0" },

  header: {
    backgroundColor: Colors.white, paddingHorizontal: 16, paddingTop: 14, paddingBottom: 16,
    borderBottomWidth: 1, borderBottomColor: Colors.gray[100],
  },
  headerTitle: { fontSize: 20, fontWeight: "800", color: Colors.black },
  statsRow: { flexDirection: "row", gap: 10, marginTop: 10 },
  statBadge: {
    flexDirection: "row", alignItems: "center", backgroundColor: "#E8F5E9",
    paddingHorizontal: 10, paddingVertical: 5, borderRadius: 12, gap: 6,
  },
  statDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: "#4CAF50" },
  statText: { fontSize: 12, fontWeight: "700", color: "#4CAF50" },

  groupWrap: { marginTop: 16, paddingHorizontal: 16 },
  groupHeader: { flexDirection: "row", alignItems: "center", marginBottom: 12, gap: 8 },
  groupIcon: { fontSize: 18 },
  groupTitle: { fontSize: 15, fontWeight: "700", color: Colors.black, flex: 1 },
  groupCount: { fontSize: 12, fontWeight: "600", color: Colors.gray[400], backgroundColor: Colors.gray[100], paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8 },

  modGrid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },

  modCard: {
    width: CARD_W, backgroundColor: Colors.white, borderRadius: 14, padding: 12,
    alignItems: "center", borderWidth: 1, borderColor: Colors.gray[100],
  },
  modCardDisabled: { opacity: 0.55 },
  modIconCircle: { width: 42, height: 42, borderRadius: 14, alignItems: "center", justifyContent: "center", marginBottom: 8 },
  modIcon: { fontSize: 20 },
  modLabel: { fontSize: 11, fontWeight: "600", color: Colors.black, textAlign: "center", lineHeight: 15, height: 30, marginBottom: 6 },
  modLabelDisabled: { color: Colors.gray[400] },

  liveBadge: { backgroundColor: "#E8F5E9", paddingHorizontal: 8, paddingVertical: 2, borderRadius: 6 },
  liveBadgeText: { fontSize: 9, fontWeight: "800", color: "#4CAF50" },
  comingBadge: { backgroundColor: "#FFF3E0", paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6 },
  comingBadgeText: { fontSize: 8, fontWeight: "700", color: "#FF9800" },
})
