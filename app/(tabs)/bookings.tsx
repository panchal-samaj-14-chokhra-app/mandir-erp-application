import { View, Text, StyleSheet } from "react-native"
import { Colors } from "@/constants/Colors"

export default function BookingsScreen() {
  return (
    <View style={styles.container}>
      <Text style={styles.title}>बुकिंग एक्टिविटी</Text>
      <Text style={styles.subtitle}>जल्द आ रहा है...</Text>
    </View>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1, justifyContent: "center", alignItems: "center", backgroundColor: Colors.background },
  title: { fontSize: 24, fontWeight: "700", color: Colors.black },
  subtitle: { fontSize: 14, color: Colors.gray[500], marginTop: 8 },
})
