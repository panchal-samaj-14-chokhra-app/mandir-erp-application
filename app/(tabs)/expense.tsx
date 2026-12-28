import { View, Text, StyleSheet, StatusBar } from "react-native"
import { LinearGradient } from "expo-linear-gradient"
import { Colors } from "@/constants/Colors"

export default function ExpenseScreen() {
  return (
    <View style={s.root}>
      <LinearGradient colors={[Colors.gradient.start, Colors.gradient.end]} style={s.header} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }}>
        <Text style={s.headerTitle}>खर्च प्रबंधन</Text>
      </LinearGradient>
      <View style={s.body}>
        <View style={s.iconWrap}><Text style={{ fontSize: 48 }}>💸</Text></View>
        <Text style={s.title}>खर्च प्रबंधन</Text>
        <Text style={s.sub}>जल्द आ रहा है...</Text>
        <Text style={s.desc}>खर्च दर्ज करें, अनुमोदन प्रबंधित करें, वाउचर बनाएं</Text>
      </View>
    </View>
  )
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#FAFAFA" },
  header: { paddingHorizontal: 16, paddingTop: (StatusBar.currentHeight || 44) + 6, paddingBottom: 14, alignItems: "center" },
  headerTitle: { fontSize: 17, fontWeight: "800", color: Colors.white },
  body: { flex: 1, justifyContent: "center", alignItems: "center", padding: 32 },
  iconWrap: { width: 80, height: 80, borderRadius: 24, backgroundColor: "#FFF3E0", alignItems: "center", justifyContent: "center", marginBottom: 16 },
  title: { fontSize: 20, fontWeight: "800", color: Colors.black, marginBottom: 4 },
  sub: { fontSize: 14, color: Colors.primary, fontWeight: "600", marginBottom: 12 },
  desc: { fontSize: 13, color: Colors.gray[400], textAlign: "center", lineHeight: 20 },
})
