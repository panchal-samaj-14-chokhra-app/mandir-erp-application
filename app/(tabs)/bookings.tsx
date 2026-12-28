import { useState, useCallback, useMemo } from "react"
import {
  View, Text, StyleSheet, ScrollView, RefreshControl, TouchableOpacity,
  TextInput, ActivityIndicator, FlatList, Dimensions, StatusBar,
} from "react-native"
import { LinearGradient } from "expo-linear-gradient"
import { useInfiniteQuery } from "@tanstack/react-query"
import api from "@/lib/api"
import { Colors } from "@/constants/Colors"

const { width } = Dimensions.get("window")
const fmt = (n: number) => `₹${n.toLocaleString("hi-IN")}`

const STATUS: Record<string, { label: string; bg: string; color: string }> = {
  PAID: { label: "सफल", bg: "#DEF7EC", color: "#059669" },
  confirmed: { label: "पुष्ट", bg: "#DEF7EC", color: "#059669" },
  PENDING: { label: "लंबित", bg: "#FEF3C7", color: "#D97706" },
  pending: { label: "लंबित", bg: "#FEF3C7", color: "#D97706" },
  CANCELLED: { label: "रद्द", bg: "#FEE2E2", color: "#DC2626" },
  cancelled: { label: "रद्द", bg: "#FEE2E2", color: "#DC2626" },
  FAILED: { label: "असफल", bg: "#FEE2E2", color: "#DC2626" },
  REFUNDED: { label: "वापसी", bg: "#DBEAFE", color: "#2563EB" },
  blocked: { label: "बंद", bg: "#F3F4F6", color: "#6B7280" },
}

const PAY_LABEL: Record<string, string> = {
  CASH: "नकद", UPI: "UPI", POS_CARD: "कार्ड", POS: "POS/कार्ड",
  CHEQUE: "चेक", DD: "डिमांड ड्राफ्ट", OTHER: "अन्य",
}

const SLOT_LABEL: Record<string, string> = {
  pratah: "प्रातः दर्शन श्रृंगार", madhyantar: "मध्यान्तर श्रृंगार",
}

const PURPOSE_LABEL: Record<string, string> = {
  general: "सामान्य दान", construction: "मंदिर निर्माण", maintenance: "मंदिर रखरखाव",
  mata_charan: "माता रानी समर्पण", puja: "पूजा/अनुष्ठान", navratri: "नवरात्रि उत्सव",
  bhog: "भोग/प्रसाद सेवा", anna_kshetra: "अन्न क्षेत्र", gau_seva: "गौ सेवा", other: "अन्य",
}

type TabKey = "seva" | "shringar" | "cash" | "vastu"

const TABS: { key: TabKey; label: string; icon: string; accent: string }[] = [
  { key: "seva", label: "सेवा बुकिंग", icon: "🛒", accent: Colors.primary },
  { key: "shringar", label: "श्रृंगार", icon: "✨", accent: "#8B5CF6" },
  { key: "cash", label: "नकद दान", icon: "💵", accent: "#10B981" },
  { key: "vastu", label: "वस्तु दान", icon: "🎁", accent: "#3B82F6" },
]

const TAB_API: Record<TabKey, string> = {
  seva: "/seva-counter/bookings",
  shringar: "/shringar/admin/bookings",
  cash: "/cash-donation/list",
  vastu: "/physical-donation/list",
}

function fmtDate(d: string | undefined | null) {
  if (!d) return ""
  try {
    const dt = new Date(d)
    return dt.toLocaleDateString("hi-IN", { day: "numeric", month: "short", year: "numeric" }) +
      " " + dt.toLocaleTimeString("hi-IN", { hour: "2-digit", minute: "2-digit" })
  } catch { return d }
}

function StatusBadge({ status }: { status: string }) {
  const s = STATUS[status] || STATUS.PENDING
  return (
    <View style={[st.badge, { backgroundColor: s.bg }]}>
      <Text style={[st.badgeText, { color: s.color }]}>{s.label}</Text>
    </View>
  )
}

function PayBadge({ method }: { method: string }) {
  return (
    <View style={[st.badge, { backgroundColor: Colors.card.blue }]}>
      <Text style={[st.badgeText, { color: "#2563EB" }]}>{PAY_LABEL[method] || method}</Text>
    </View>
  )
}

// ── Seva Booking Card ──
function SevaCard({ item }: { item: any }) {
  const items = item.items || item.bookingItems || []
  const amount = item.totalAmount || item.amount || items.reduce((s: number, i: any) => s + (i.price || 0) * (i.quantity || 1), 0)
  return (
    <View style={[st.card, { borderLeftColor: Colors.primary }]}>
      <View style={st.cardTop}>
        <View style={{ flex: 1 }}>
          <Text style={st.cardName}>{item.customerName || "—"}</Text>
          {item.customerPhone ? <Text style={st.cardPhone}>{item.customerPhone}</Text> : null}
        </View>
        <Text style={st.cardAmt}>{fmt(amount)}</Text>
      </View>
      {items.length > 0 && (
        <View style={st.itemsList}>
          {items.map((it: any, i: number) => (
            <Text key={i} style={st.itemLine}>
              • {it.name || it.serviceName}{it.quantity > 1 ? ` × ${it.quantity}` : ""}
              {it.price ? ` — ${fmt(it.price * (it.quantity || 1))}` : ""}
            </Text>
          ))}
        </View>
      )}
      <View style={st.cardBottom}>
        <StatusBadge status={item.paymentStatus || item.status || "PENDING"} />
        {item.paymentMethod && <PayBadge method={item.paymentMethod} />}
        <Text style={st.cardDate}>{fmtDate(item.createdAt)}</Text>
      </View>
    </View>
  )
}

// ── Shringar Booking Card ──
function ShringarCard({ item }: { item: any }) {
  return (
    <View style={[st.card, { borderLeftColor: "#8B5CF6" }]}>
      <View style={st.cardTop}>
        <View style={{ flex: 1 }}>
          <Text style={st.cardName}>{item.name || "—"}</Text>
          {item.phone ? <Text style={st.cardPhone}>{item.phone}</Text> : null}
        </View>
        <Text style={st.cardAmt}>{fmt(item.amount || 2100)}</Text>
      </View>
      <View style={st.detailRow}>
        <Text style={st.detailIcon}>📅</Text>
        <Text style={st.detailText}>{item.date || "—"}</Text>
        <Text style={st.detailSep}>·</Text>
        <Text style={st.detailText}>{SLOT_LABEL[item.slot] || item.slot || "—"}</Text>
      </View>
      <View style={st.cardBottom}>
        <StatusBadge status={item.paymentStatus || item.status || "PENDING"} />
        {item.paymentMethod && <PayBadge method={item.paymentMethod} />}
        <Text style={st.cardDate}>{fmtDate(item.createdAt)}</Text>
      </View>
    </View>
  )
}

// ── Cash Donation Card ──
function CashCard({ item }: { item: any }) {
  const purpose = PURPOSE_LABEL[item.purpose] || item.customPurpose || item.purpose || "—"
  return (
    <View style={[st.card, { borderLeftColor: "#10B981" }]}>
      <View style={st.cardTop}>
        <View style={{ flex: 1 }}>
          <Text style={st.cardName}>{item.donorName || "—"}</Text>
          {item.donorPhone ? <Text style={st.cardPhone}>{item.donorPhone}</Text> : null}
        </View>
        <Text style={st.cardAmt}>{fmt(item.totalAmount || 0)}</Text>
      </View>
      <View style={st.detailRow}>
        <Text style={st.detailIcon}>🎯</Text>
        <Text style={st.detailText}>{purpose}</Text>
      </View>
      {item.paymentMethod === "CASH" && (item.totalNotes > 0 || item.totalCoins > 0) && (
        <View style={st.denomRow}>
          {item.totalNotes > 0 && <Text style={st.denomText}>💵 नोट: {fmt(item.totalNotes)}</Text>}
          {item.totalCoins > 0 && <Text style={st.denomText}>🪙 सिक्के: {fmt(item.totalCoins)}</Text>}
        </View>
      )}
      <View style={st.cardBottom}>
        <StatusBadge status={item.paymentStatus || "PAID"} />
        {item.paymentMethod && <PayBadge method={item.paymentMethod} />}
        <Text style={st.cardDate}>{fmtDate(item.createdAt)}</Text>
      </View>
    </View>
  )
}

// ── Vastu Donation Card ──
function VastuCard({ item }: { item: any }) {
  const items = item.items || []
  return (
    <View style={[st.card, { borderLeftColor: "#3B82F6" }]}>
      <View style={st.cardTop}>
        <View style={{ flex: 1 }}>
          <Text style={st.cardName}>{item.donorName || "—"}</Text>
          {item.donorPhone ? <Text style={st.cardPhone}>{item.donorPhone}</Text> : null}
        </View>
        {item.estimatedValue ? <Text style={st.cardAmt}>{fmt(item.estimatedValue)}</Text> : null}
      </View>
      {items.length > 0 && (
        <View style={st.itemsList}>
          {items.map((it: any, i: number) => (
            <Text key={i} style={st.itemLine}>
              • {it.name || it.itemName}{it.quantity > 1 ? ` × ${it.quantity}` : ""}
            </Text>
          ))}
        </View>
      )}
      <View style={st.cardBottom}>
        <StatusBadge status={item.status || "confirmed"} />
        <Text style={st.cardDate}>{fmtDate(item.createdAt || item.donationDate)}</Text>
      </View>
    </View>
  )
}

// ── Main Screen ──
export default function BookingsScreen() {
  const [tab, setTab] = useState<TabKey>("seva")
  const [search, setSearch] = useState("")
  const [debouncedSearch, setDebouncedSearch] = useState("")
  const searchTimerRef = useState<ReturnType<typeof setTimeout> | null>(null)

  const handleSearch = (text: string) => {
    setSearch(text)
    if (searchTimerRef[0]) clearTimeout(searchTimerRef[0])
    searchTimerRef[0] = setTimeout(() => setDebouncedSearch(text), 500)
  }

  const {
    data, isLoading, isFetchingNextPage, hasNextPage, fetchNextPage, refetch,
  } = useInfiniteQuery({
    queryKey: ["bookings", tab, debouncedSearch],
    queryFn: async ({ pageParam = 1 }) => {
      const params: any = { page: pageParam, limit: 20 }
      if (debouncedSearch) params.search = debouncedSearch
      const res = await api.get(TAB_API[tab], { params })
      const d = res.data
      const list = d.data?.bookings || d.data?.donations || d.data || d.bookings || d.donations || []
      const totalPages = d.data?.totalPages || d.totalPages || 1
      return { list: Array.isArray(list) ? list : [], page: pageParam, totalPages }
    },
    getNextPageParam: (last) => last.page < last.totalPages ? last.page + 1 : undefined,
    initialPageParam: 1,
  })

  const allItems = useMemo(() => {
    if (!data?.pages) return []
    return data.pages.flatMap(p => p.list)
  }, [data])

  const [refreshing, setRefreshing] = useState(false)
  const onRefresh = useCallback(async () => {
    setRefreshing(true)
    await refetch()
    setRefreshing(false)
  }, [refetch])

  const renderItem = useCallback(({ item }: { item: any }) => {
    switch (tab) {
      case "seva": return <SevaCard item={item} />
      case "shringar": return <ShringarCard item={item} />
      case "cash": return <CashCard item={item} />
      case "vastu": return <VastuCard item={item} />
    }
  }, [tab])

  const currentTab = TABS.find(t => t.key === tab)!

  return (
    <View style={st.root}>
      {/* Orange Header */}
      <LinearGradient colors={[Colors.gradient.start, Colors.gradient.end]} style={st.header} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }}>
        <Text style={{ fontSize: 20 }}>📋</Text>
        <Text style={st.headerTitle}>बुकिंग एक्टिविटी</Text>
        <View style={{ width: 20 }} />
      </LinearGradient>

      {/* Tab Chips */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={st.tabRow}>
        {TABS.map(t => (
          <TouchableOpacity
            key={t.key}
            style={[st.tabChip, tab === t.key && { backgroundColor: t.accent, borderColor: t.accent }]}
            onPress={() => { setTab(t.key); setSearch(""); setDebouncedSearch("") }}
            activeOpacity={0.7}
          >
            <Text style={{ fontSize: 14 }}>{t.icon}</Text>
            <Text style={[st.tabChipText, tab === t.key && st.tabChipTextActive]}>{t.label}</Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      {/* Search */}
      <View style={st.searchWrap}>
        <Text style={{ fontSize: 14, color: Colors.primary }}>🔍</Text>
        <TextInput
          style={st.searchInput}
          placeholder="नाम या फ़ोन से खोजें..."
          placeholderTextColor={Colors.gray[400]}
          value={search}
          onChangeText={handleSearch}
        />
        {search.length > 0 && (
          <TouchableOpacity onPress={() => { setSearch(""); setDebouncedSearch("") }}>
            <Text style={{ color: Colors.gray[400], fontSize: 16 }}>✕</Text>
          </TouchableOpacity>
        )}
      </View>

      {/* Results */}
      {isLoading ? (
        <View style={st.centerBox}><ActivityIndicator size="large" color={Colors.primary} /></View>
      ) : allItems.length === 0 ? (
        <View style={st.centerBox}>
          <Text style={{ fontSize: 40, marginBottom: 12 }}>{currentTab.icon}</Text>
          <Text style={st.emptyTitle}>कोई रिकॉर्ड नहीं</Text>
          <Text style={st.emptySub}>
            {debouncedSearch ? `"${debouncedSearch}" से कोई परिणाम नहीं मिला` : `अभी कोई ${currentTab.label} नहीं है`}
          </Text>
        </View>
      ) : (
        <FlatList
          data={allItems}
          keyExtractor={(item, i) => item.id || item._id || `${i}`}
          renderItem={renderItem}
          contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 20, paddingTop: 8 }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={Colors.primary} />}
          onEndReached={() => { if (hasNextPage && !isFetchingNextPage) fetchNextPage() }}
          onEndReachedThreshold={0.5}
          ListFooterComponent={isFetchingNextPage ? (
            <View style={{ paddingVertical: 16 }}><ActivityIndicator color={Colors.primary} /></View>
          ) : undefined}
        />
      )}
    </View>
  )
}

const st = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#FAFAFA" },

  header: {
    flexDirection: "row", alignItems: "center", justifyContent: "space-between",
    paddingHorizontal: 16, paddingTop: (StatusBar.currentHeight || 44) + 6, paddingBottom: 14,
  },
  headerTitle: { fontSize: 17, fontWeight: "800", color: Colors.white },

  tabRow: { paddingHorizontal: 16, paddingVertical: 10, gap: 8 },
  tabChip: {
    flexDirection: "row", alignItems: "center", gap: 6,
    paddingHorizontal: 14, paddingVertical: 8, borderRadius: 20,
    backgroundColor: Colors.white, borderWidth: 1.5, borderColor: Colors.gray[200],
  },
  tabChipText: { fontSize: 12, fontWeight: "600", color: Colors.gray[600] },
  tabChipTextActive: { color: Colors.white },

  searchWrap: {
    flexDirection: "row", alignItems: "center", marginHorizontal: 16, marginBottom: 8,
    backgroundColor: Colors.white, borderRadius: 12, paddingHorizontal: 14,
    borderWidth: 1, borderColor: Colors.gray[200], height: 44,
  },
  searchInput: { flex: 1, marginLeft: 8, fontSize: 14, color: Colors.black },

  centerBox: { flex: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: 32 },
  emptyTitle: { fontSize: 16, fontWeight: "700", color: Colors.gray[600], marginBottom: 4 },
  emptySub: { fontSize: 13, color: Colors.gray[400], textAlign: "center" },

  card: {
    backgroundColor: Colors.white, borderRadius: 14, padding: 14, marginBottom: 10,
    borderWidth: 1, borderColor: Colors.gray[100],
    borderLeftWidth: 4,
  },
  cardTop: { flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", marginBottom: 6 },
  cardName: { fontSize: 15, fontWeight: "700", color: Colors.black },
  cardPhone: { fontSize: 12, color: Colors.gray[400], marginTop: 2 },
  cardAmt: { fontSize: 16, fontWeight: "800", color: Colors.primary },

  itemsList: { marginBottom: 8, paddingLeft: 2 },
  itemLine: { fontSize: 12, color: Colors.gray[600], lineHeight: 18 },

  detailRow: { flexDirection: "row", alignItems: "center", gap: 4, marginBottom: 8 },
  detailIcon: { fontSize: 12 },
  detailText: { fontSize: 12, color: Colors.gray[600] },
  detailSep: { fontSize: 12, color: Colors.gray[300], marginHorizontal: 2 },

  denomRow: { flexDirection: "row", gap: 12, marginBottom: 8 },
  denomText: { fontSize: 11, color: Colors.gray[500] },

  cardBottom: { flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" },
  cardDate: { fontSize: 11, color: Colors.gray[400], marginLeft: "auto" },

  badge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 },
  badgeText: { fontSize: 10, fontWeight: "700" },
})
