import { View, Text, StyleSheet, ScrollView, RefreshControl } from "react-native"
import { useState, useCallback } from "react"
import { useQuery } from "@tanstack/react-query"
import api from "@/lib/api"
import { Colors } from "@/constants/Colors"
import { useAuth } from "@/lib/auth"

type DashboardStats = {
  todayIncome: number
  todayExpense: number
  monthIncome: number
  monthExpense: number
  pendingApprovals: number
  todayBookings: number
}

const fmt = (n: number) => `₹${n.toLocaleString("hi-IN")}`

function StatCard({ title, value, color, bg }: { title: string; value: string; color: string; bg: string }) {
  return (
    <View style={[styles.statCard, { backgroundColor: bg }]}>
      <Text style={styles.statTitle}>{title}</Text>
      <Text style={[styles.statValue, { color }]}>{value}</Text>
    </View>
  )
}

export default function DashboardScreen() {
  const { user } = useAuth()
  const [refreshing, setRefreshing] = useState(false)

  const { data, isLoading, refetch } = useQuery({
    queryKey: ["dashboard-stats"],
    queryFn: async () => {
      const { data } = await api.get("/financial/dashboard")
      return data.data as DashboardStats
    },
  })

  const onRefresh = useCallback(async () => {
    setRefreshing(true)
    await refetch()
    setRefreshing(false)
  }, [refetch])

  return (
    <ScrollView
      style={styles.container}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={Colors.primary} />}
    >
      <View style={styles.greeting}>
        <Text style={styles.greetingText}>🙏 नमस्ते</Text>
        <Text style={styles.roleText}>
          {user?.role === "SUPER_ADMIN" ? "सुपर एडमिन" : "मंदिर एडमिन"}
        </Text>
      </View>

      <Text style={styles.sectionTitle}>आज का सारांश</Text>
      <View style={styles.grid}>
        <StatCard
          title="आज की आय"
          value={isLoading ? "..." : fmt(data?.todayIncome || 0)}
          color={Colors.success}
          bg={Colors.successLight}
        />
        <StatCard
          title="आज का खर्च"
          value={isLoading ? "..." : fmt(data?.todayExpense || 0)}
          color={Colors.danger}
          bg={Colors.dangerLight}
        />
        <StatCard
          title="आज की बुकिंग"
          value={isLoading ? "..." : String(data?.todayBookings || 0)}
          color={Colors.info}
          bg={Colors.infoLight}
        />
        <StatCard
          title="लंबित अनुमोदन"
          value={isLoading ? "..." : String(data?.pendingApprovals || 0)}
          color={Colors.warning}
          bg={Colors.warningLight}
        />
      </View>

      <Text style={styles.sectionTitle}>इस माह</Text>
      <View style={styles.grid}>
        <StatCard
          title="मासिक आय"
          value={isLoading ? "..." : fmt(data?.monthIncome || 0)}
          color={Colors.success}
          bg={Colors.successLight}
        />
        <StatCard
          title="मासिक खर्च"
          value={isLoading ? "..." : fmt(data?.monthExpense || 0)}
          color={Colors.danger}
          bg={Colors.dangerLight}
        />
      </View>

      <View style={{ height: 40 }} />
    </ScrollView>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  greeting: {
    backgroundColor: Colors.primary, padding: 20, paddingTop: 12,
    borderBottomLeftRadius: 24, borderBottomRightRadius: 24,
  },
  greetingText: { fontSize: 24, fontWeight: "700", color: Colors.white },
  roleText: { fontSize: 14, color: "rgba(255,255,255,0.8)", marginTop: 4 },
  sectionTitle: {
    fontSize: 18, fontWeight: "700", color: Colors.black,
    marginHorizontal: 16, marginTop: 24, marginBottom: 12,
  },
  grid: {
    flexDirection: "row", flexWrap: "wrap",
    paddingHorizontal: 12, gap: 8,
  },
  statCard: {
    width: "48%", borderRadius: 16, padding: 16,
    flexGrow: 1, minWidth: 150,
  },
  statTitle: { fontSize: 12, fontWeight: "600", color: Colors.gray[600], marginBottom: 8 },
  statValue: { fontSize: 22, fontWeight: "800" },
})
