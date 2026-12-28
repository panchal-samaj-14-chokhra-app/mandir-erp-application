import { View, Text, StyleSheet, ScrollView, RefreshControl, Dimensions, TouchableOpacity, StatusBar } from "react-native"
import { useState, useCallback } from "react"
import { useQuery } from "@tanstack/react-query"
import { LinearGradient } from "expo-linear-gradient"
import api from "@/lib/api"
import { Colors } from "@/constants/Colors"
import { useAuth } from "@/lib/auth"
import { useMode } from "@/lib/mode"
import { router } from "expo-router"

type IncomeExpenseItem = { count: number; amount: number }
type DashboardData = {
  today: {
    totalIncome: number
    totalExpense: number
    netIncome: number
    pujaBookings: { count: number; amount: number; counter: IncomeExpenseItem; website: IncomeExpenseItem }
    cashDonations: IncomeExpenseItem
    onlineDonations: IncomeExpenseItem
    donationBox: IncomeExpenseItem
    bankDeposits: IncomeExpenseItem
    bankWithdrawals: IncomeExpenseItem
    vastuDonations: { count: number }
    shringar: { total: number; confirmed: number; pending: number; revenue: number }
  }
  month: {
    totalIncome: number
    totalExpense: number
    netBalance: number
    onlineDonations: IncomeExpenseItem
  }
  alerts: Array<{ type: string; title: string; message: string }>
  recentTransactions: Array<{
    id: string
    transactionDate: string
    type: string
    category: string
    amount: number
    description: string
    paymentMode: string
    donorName?: string
    vendorName?: string
  }>
  weeklyTrend: Array<{ date: string; income: number; expense: number }>
}

const fmt = (n: number) => `₹${n.toLocaleString("hi-IN")}`
const { width } = Dimensions.get("window")
const cardWidth = (width - 48 - 12) / 2

function StatCard({ title, value, sub, color, bg }: { title: string; value: string; sub?: string; color: string; bg: string }) {
  return (
    <View style={[styles.statCard, { backgroundColor: bg }]}>
      <Text style={styles.statTitle}>{title}</Text>
      <Text style={[styles.statValue, { color }]} numberOfLines={1} adjustsFontSizeToFit>{value}</Text>
      {sub ? <Text style={styles.statSub}>{sub}</Text> : null}
    </View>
  )
}

function AlertCard({ title, message, type }: { title: string; message: string; type: string }) {
  const bg = type === "warning" ? Colors.warningLight : Colors.infoLight
  const border = type === "warning" ? Colors.warning : Colors.info
  return (
    <View style={[styles.alertCard, { backgroundColor: bg, borderLeftColor: border }]}>
      <Text style={[styles.alertTitle, { color: border }]}>{title}</Text>
      <Text style={styles.alertMessage}>{message}</Text>
    </View>
  )
}

function TransactionRow({ item }: { item: DashboardData["recentTransactions"][0] }) {
  const isIncome = item.type === "INCOME"
  return (
    <View style={styles.txRow}>
      <View style={[styles.txDot, { backgroundColor: isIncome ? Colors.success : Colors.danger }]} />
      <View style={{ flex: 1 }}>
        <Text style={styles.txDesc} numberOfLines={1}>{item.description || item.category}</Text>
        <Text style={styles.txMeta}>{item.donorName || item.vendorName || item.paymentMode || ""}</Text>
      </View>
      <Text style={[styles.txAmount, { color: isIncome ? Colors.success : Colors.danger }]}>
        {isIncome ? "+" : "-"}{fmt(item.amount)}
      </Text>
    </View>
  )
}

export default function DashboardScreen() {
  const { user } = useAuth()
  const { setMode } = useMode()
  const [refreshing, setRefreshing] = useState(false)

  const { data, isLoading, refetch } = useQuery({
    queryKey: ["dashboard-360"],
    queryFn: async () => {
      const res = await api.get("/dashboard/360")
      return res.data.data as DashboardData
    },
  })

  const onRefresh = useCallback(async () => {
    setRefreshing(true)
    await refetch()
    setRefreshing(false)
  }, [refetch])

  const t = data?.today
  const m = data?.month

  return (
    <ScrollView
      style={styles.container}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={Colors.primary} />}
    >
      <LinearGradient colors={[Colors.gradient.headerStart, Colors.gradient.headerEnd]} style={styles.greeting}>
        <View>
          <Text style={styles.greetingText}>🙏 नमस्ते</Text>
          <Text style={styles.roleText}>
            {user?.role === "SUPER_ADMIN" ? "सुपर एडमिन" : "मंदिर एडमिन"}
          </Text>
        </View>
        <TouchableOpacity style={{ backgroundColor: "rgba(255,255,255,0.3)", paddingHorizontal: 14, paddingVertical: 8, borderRadius: 10, borderWidth: 1, borderColor: "rgba(255,255,255,0.5)" }} onPress={() => { setMode("erp"); router.replace("/more" as any) }}>
          <Text style={{ fontSize: 12, fontWeight: "700", color: "#fff" }}>मंदिर ERP →</Text>
        </TouchableOpacity>
      </LinearGradient>

      {data?.alerts?.map((a, i) => (
        <AlertCard key={i} title={a.title} message={a.message} type={a.type} />
      ))}

      <Text style={styles.sectionTitle}>आज का सारांश</Text>
      <View style={styles.grid}>
        <StatCard title="कुल आय" value={isLoading ? "..." : fmt(t?.totalIncome || 0)} color={Colors.success} bg={Colors.successLight} />
        <StatCard title="कुल खर्च" value={isLoading ? "..." : fmt(t?.totalExpense || 0)} color={Colors.danger} bg={Colors.dangerLight} />
      </View>

      <Text style={styles.sectionTitle}>आज का विवरण</Text>
      <View style={styles.grid}>
        <StatCard title="पूजा बुकिंग" value={isLoading ? "..." : fmt(t?.pujaBookings?.amount || 0)} sub={isLoading ? "" : `${t?.pujaBookings?.count || 0} बुकिंग`} color={Colors.info} bg={Colors.infoLight} />
        <StatCard title="नकद दान" value={isLoading ? "..." : fmt(t?.cashDonations?.amount || 0)} sub={isLoading ? "" : `${t?.cashDonations?.count || 0} दान`} color={Colors.success} bg={Colors.successLight} />
        <StatCard title="ऑनलाइन दान" value={isLoading ? "..." : fmt(t?.onlineDonations?.amount || 0)} sub={isLoading ? "" : `${t?.onlineDonations?.count || 0} दान`} color={Colors.info} bg={Colors.infoLight} />
        <StatCard title="श्रृंगार" value={isLoading ? "..." : fmt(t?.shringar?.revenue || 0)} sub={isLoading ? "" : `${t?.shringar?.total || 0} बुकिंग`} color={Colors.warning} bg={Colors.warningLight} />
        <StatCard title="दान पेटी" value={isLoading ? "..." : fmt(t?.donationBox?.amount || 0)} sub={isLoading ? "" : `${t?.donationBox?.count || 0} बार`} color={Colors.success} bg={Colors.successLight} />
        <StatCard title="शुद्ध आय" value={isLoading ? "..." : fmt(t?.netIncome || 0)} color={t && t.netIncome >= 0 ? Colors.success : Colors.danger} bg={t && t.netIncome >= 0 ? Colors.successLight : Colors.dangerLight} />
      </View>

      <Text style={styles.sectionTitle}>इस माह</Text>
      <View style={styles.grid}>
        <StatCard title="मासिक आय" value={isLoading ? "..." : fmt(m?.totalIncome || 0)} color={Colors.success} bg={Colors.successLight} />
        <StatCard title="मासिक खर्च" value={isLoading ? "..." : fmt(m?.totalExpense || 0)} color={Colors.danger} bg={Colors.dangerLight} />
      </View>

      {data?.recentTransactions?.length ? (
        <View style={styles.txSection}>
          <Text style={styles.sectionTitle}>हाल के लेन-देन</Text>
          <View style={styles.txCard}>
            {data.recentTransactions.map((tx, i) => (
              <TransactionRow key={tx.id || i} item={tx} />
            ))}
          </View>
        </View>
      ) : null}

      <View style={{ height: 40 }} />
    </ScrollView>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  greeting: { padding: 24, paddingTop: (StatusBar.currentHeight || 44) + 6, borderBottomLeftRadius: 28, borderBottomRightRadius: 28, flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  greetingText: { fontSize: 26, fontWeight: "800", color: Colors.white },
  roleText: { fontSize: 14, color: "rgba(255,255,255,0.8)", marginTop: 4 },
  sectionTitle: { fontSize: 17, fontWeight: "700", color: Colors.black, marginHorizontal: 16, marginTop: 24, marginBottom: 12 },
  grid: { flexDirection: "row", flexWrap: "wrap", paddingHorizontal: 16, gap: 12 },
  statCard: { width: cardWidth, borderRadius: 20, padding: 16, shadowColor: Colors.shadow.card, shadowOffset: { width: 0, height: 2 }, shadowOpacity: 1, shadowRadius: 8, elevation: 2 },
  statTitle: { fontSize: 12, fontWeight: "600", color: Colors.gray[500], marginBottom: 6 },
  statValue: { fontSize: 20, fontWeight: "800" },
  statSub: { fontSize: 11, color: Colors.gray[400], marginTop: 4 },
  alertCard: { marginHorizontal: 16, marginTop: 16, borderRadius: 14, padding: 14, borderLeftWidth: 4 },
  alertTitle: { fontSize: 14, fontWeight: "700", marginBottom: 4 },
  alertMessage: { fontSize: 13, color: Colors.gray[600] },
  txSection: { marginBottom: 8 },
  txCard: { marginHorizontal: 16, backgroundColor: Colors.white, borderRadius: 20, overflow: "hidden", shadowColor: Colors.shadow.elevated, shadowOffset: { width: 0, height: 2 }, shadowOpacity: 1, shadowRadius: 8, elevation: 2 },
  txRow: { flexDirection: "row", alignItems: "center", paddingHorizontal: 16, paddingVertical: 14, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: Colors.gray[100] },
  txDot: { width: 8, height: 8, borderRadius: 4, marginRight: 12 },
  txDesc: { fontSize: 14, fontWeight: "600", color: Colors.black },
  txMeta: { fontSize: 11, color: Colors.gray[400], marginTop: 2 },
  txAmount: { fontSize: 14, fontWeight: "700", marginLeft: 8 },
})
