import { useState, useCallback, useMemo } from "react"
import {
  View, Text, StyleSheet, ScrollView, RefreshControl, TouchableOpacity,
  TextInput, ActivityIndicator, FlatList, Dimensions, StatusBar, Modal,
} from "react-native"
import { LinearGradient } from "expo-linear-gradient"
import { useInfiniteQuery } from "@tanstack/react-query"
import api from "@/lib/api"
import { Colors } from "@/constants/Colors"

const { width } = Dimensions.get("window")
const fmt = (n: number) => `₹${n.toLocaleString("hi-IN")}`
const CELL_SIZE = (width - 32 - 12) / 7
const MONTHS_HI = ["जनवरी","फ़रवरी","मार्च","अप्रैल","मई","जून","जुलाई","अगस्त","सितंबर","अक्टूबर","नवंबर","दिसंबर"]
const WEEKDAYS_HI = ["रवि","सोम","मंगल","बुध","गुरु","शुक्र","शनि"]
const WEEKDAYS_LONG = ["रविवार","सोमवार","मंगलवार","बुधवार","गुरुवार","शुक्रवार","शनिवार"]
const pad = (n: number) => String(n).padStart(2, "0")
const ymd = (y: number, m: number, d: number) => `${y}-${pad(m + 1)}-${pad(d)}`

const todayIST = () => {
  const d = new Date()
  const off = d.getTimezoneOffset()
  const ist = new Date(d.getTime() + (330 + off) * 60000)
  return `${ist.getFullYear()}-${pad(ist.getMonth() + 1)}-${pad(ist.getDate())}`
}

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

// ── Shringar Calendar View (history only) ──
function ShringarCalendarView({ bookings, refreshing, onRefresh }: { bookings: any[]; refreshing: boolean; onRefresh: () => void }) {
  const today = todayIST()
  const [monthIdx, setMonthIdx] = useState(0)
  const [selectedDate, setSelectedDate] = useState("")

  const active = useMemo(() => bookings.filter((b: any) => b.status !== "cancelled"), [bookings])
  const byDate = useMemo(() => {
    const m = new Map<string, any[]>()
    for (const b of active) {
      if (!b.date) continue
      const list = m.get(b.date) || []
      list.push(b)
      m.set(b.date, list)
    }
    return m
  }, [active])

  const months = useMemo(() => {
    const [y, m] = today.split("-").map(Number)
    return Array.from({ length: 13 }, (_, i) => {
      const d = new Date(Date.UTC(y, m - 1 + i, 1))
      return { y: d.getUTCFullYear(), m: d.getUTCMonth() }
    })
  }, [today])

  const cur = months[monthIdx] || months[0]
  const firstWd = new Date(Date.UTC(cur.y, cur.m, 1)).getUTCDay()
  const daysInMonth = new Date(Date.UTC(cur.y, cur.m + 1, 0)).getUTCDate()
  const blanks = Array.from({ length: firstWd }, () => null)
  const days = Array.from({ length: daysInMonth }, (_, i) => i + 1)

  const dateBookings = useMemo(() => byDate.get(selectedDate) || [], [byDate, selectedDate])

  return (
    <View style={{ flex: 1 }}>
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingBottom: 20 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={Colors.primary} />}
      >
        {/* Month Navigation */}
        <View style={cal.monthHeader}>
          <TouchableOpacity onPress={() => setMonthIdx(i => Math.max(0, i - 1))} disabled={monthIdx === 0}>
            <Text style={[cal.monthArrowText, monthIdx === 0 && { opacity: 0.3 }]}>◀</Text>
          </TouchableOpacity>
          <Text style={cal.monthTitle}>{MONTHS_HI[cur.m]} {cur.y}</Text>
          <TouchableOpacity onPress={() => setMonthIdx(i => Math.min(months.length - 1, i + 1))} disabled={monthIdx === months.length - 1}>
            <Text style={[cal.monthArrowText, monthIdx === months.length - 1 && { opacity: 0.3 }]}>▶</Text>
          </TouchableOpacity>
        </View>

        {/* Month Tabs */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 16, paddingVertical: 8, gap: 6 }}>
          {months.map((mo, i) => (
            <TouchableOpacity key={`${mo.y}-${mo.m}`} style={[cal.monthTab, i === monthIdx && cal.monthTabActive]} onPress={() => setMonthIdx(i)}>
              <Text style={[cal.monthTabText, i === monthIdx && cal.monthTabTextActive]}>{MONTHS_HI[mo.m].slice(0, 3)}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>

        {/* Weekday Headers */}
        <View style={cal.weekRow}>
          {WEEKDAYS_HI.map(w => <Text key={w} style={cal.weekCell}>{w}</Text>)}
        </View>

        {/* Date Grid */}
        <View style={cal.dateGrid}>
          {blanks.map((_, i) => <View key={`b${i}`} style={cal.dateCell} />)}
          {days.map(d => {
            const date = ymd(cur.y, cur.m, d)
            const list = byDate.get(date) || []
            const past = date < today
            const hasBookings = list.length > 0
            const isBlocked = list.length > 0 && list.every((b: any) => b.status === "blocked")
            const allConfirmed = list.length > 0 && list.every((b: any) => b.status === "confirmed" || b.paymentStatus === "PAID")
            const bothSlots = list.length >= 2

            let cellBg = "#fff"
            let cellBorder = Colors.gray[200]
            let textColor = Colors.gray[700]
            if (past && !hasBookings) { cellBg = "transparent"; cellBorder = "transparent"; textColor = Colors.gray[300] }
            else if (isBlocked) { cellBg = "#F3F4F6"; cellBorder = "#D1D5DB"; textColor = "#6B7280" }
            else if (bothSlots) { cellBg = "#FFF7ED"; cellBorder = "#FDBA74"; textColor = "#C2410C" }
            else if (hasBookings && allConfirmed) { cellBg = "#DEF7EC"; cellBorder = "#86EFAC"; textColor = "#166534" }
            else if (hasBookings) { cellBg = "#FEF3C7"; cellBorder = "#FCD34D"; textColor = "#92400E" }

            return (
              <TouchableOpacity
                key={date}
                style={[cal.dateCell, { backgroundColor: cellBg, borderWidth: 1.5, borderColor: cellBorder }]}
                onPress={() => hasBookings && setSelectedDate(date)}
                activeOpacity={hasBookings ? 0.7 : 1}
              >
                <Text style={[cal.dateCellText, { color: textColor }]}>{d}</Text>
                {hasBookings && (
                  <Text style={cal.dateCellSub}>
                    {isBlocked ? "बंद" : list.length === 1 ? list[0].name?.slice(0, 4) : `${list.length}`}
                  </Text>
                )}
              </TouchableOpacity>
            )
          })}
        </View>

        {/* Legend */}
        <View style={cal.legend}>
          <View style={cal.legendItem}><View style={[cal.legendBox, { backgroundColor: "#DEF7EC", borderColor: "#86EFAC" }]} /><Text style={cal.legendText}>सफल</Text></View>
          <View style={cal.legendItem}><View style={[cal.legendBox, { backgroundColor: "#FEF3C7", borderColor: "#FCD34D" }]} /><Text style={cal.legendText}>प्रतीक्षा</Text></View>
          <View style={cal.legendItem}><View style={[cal.legendBox, { backgroundColor: "#FFF7ED", borderColor: "#FDBA74" }]} /><Text style={cal.legendText}>दोनों स्लॉट</Text></View>
          <View style={cal.legendItem}><View style={[cal.legendBox, { backgroundColor: "#F3F4F6", borderColor: "#D1D5DB" }]} /><Text style={cal.legendText}>बंद</Text></View>
        </View>
      </ScrollView>

      {/* Date Detail Modal */}
      <Modal visible={!!selectedDate} animationType="slide" transparent onRequestClose={() => setSelectedDate("")}>
        <View style={cal.modalOverlay}>
          <View style={cal.modalContent}>
            <View style={cal.modalHeader}>
              <Text style={cal.modalTitle}>
                {selectedDate ? (() => {
                  const [y, m, d] = selectedDate.split("-").map(Number)
                  const wd = new Date(Date.UTC(y, m - 1, d)).getUTCDay()
                  return `${d} ${MONTHS_HI[m - 1]} ${y} (${WEEKDAYS_LONG[wd]})`
                })() : ""}
              </Text>
              <TouchableOpacity onPress={() => setSelectedDate("")}>
                <Text style={{ fontSize: 18, color: Colors.gray[500] }}>✕</Text>
              </TouchableOpacity>
            </View>
            <ScrollView style={{ maxHeight: 400 }}>
              {(["pratah", "madhyantar"] as const).map(slotKey => {
                const booking = dateBookings.find((b: any) => b.slot === slotKey)
                const si = STATUS[booking?.status || ""] || null
                const ps = booking?.paymentStatus ? STATUS[booking.paymentStatus] : null
                return (
                  <View key={slotKey} style={[cal.slotDetail, booking
                    ? booking.status === "blocked"
                      ? { borderColor: "#D1D5DB", backgroundColor: "#F9FAFB" }
                      : booking.paymentStatus === "PAID"
                        ? { borderColor: "#86EFAC", backgroundColor: "#F0FDF4" }
                        : { borderColor: "#FDBA74", backgroundColor: "#FFF7ED" }
                    : { borderColor: "#D1D5DB", backgroundColor: "#FAFAFA" }
                  ]}>
                    <Text style={cal.slotLabel}>{SLOT_LABEL[slotKey]}</Text>
                    {booking ? (
                      <View>
                        <Text style={{ fontSize: 15, fontWeight: "700", color: Colors.black }}>{booking.status === "blocked" ? "बंद" : booking.name}</Text>
                        {booking.phone && <Text style={{ fontSize: 12, color: Colors.gray[500], marginTop: 2 }}>{booking.phone}</Text>}
                        <View style={{ flexDirection: "row", gap: 6, marginTop: 6, flexWrap: "wrap" }}>
                          {si && <View style={[st.badge, { backgroundColor: si.bg }]}><Text style={[st.badgeText, { color: si.color }]}>{si.label}</Text></View>}
                          {ps && <View style={[st.badge, { backgroundColor: ps.bg }]}><Text style={[st.badgeText, { color: ps.color }]}>{ps.label}</Text></View>}
                          {booking.amount != null && <Text style={{ fontSize: 12, fontWeight: "700", color: "#059669" }}>{fmt(booking.amount)}</Text>}
                        </View>
                        {booking.paymentMethod && <Text style={{ fontSize: 11, color: Colors.gray[400], marginTop: 4 }}>भुगतान: {PAY_LABEL[booking.paymentMethod] || booking.paymentMethod}</Text>}
                      </View>
                    ) : (
                      <Text style={{ fontSize: 13, color: Colors.gray[400], textAlign: "center", paddingVertical: 8 }}>खाली</Text>
                    )}
                  </View>
                )
              })}
            </ScrollView>
            <TouchableOpacity style={cal.modalCloseBtn} onPress={() => setSelectedDate("")}>
              <Text style={{ fontSize: 14, fontWeight: "700", color: Colors.white }}>बंद करें</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  )
}

// ── Main Screen ──
export default function BookingsScreen() {
  const [tab, setTab] = useState<TabKey>("seva")
  const [shringarView, setShringarView] = useState<"list" | "calendar">("calendar")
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
      const list = d.data?.orders || d.data?.bookings || d.data?.donations || d.data || d.bookings || d.donations || []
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

      {/* Shringar View Toggle */}
      {tab === "shringar" && (
        <View style={cal.toggleRow}>
          <TouchableOpacity style={[cal.toggleBtn, shringarView === "calendar" && cal.toggleActive]} onPress={() => setShringarView("calendar")}>
            <Text style={[cal.toggleText, shringarView === "calendar" && cal.toggleTextActive]}>📅 कैलेंडर</Text>
          </TouchableOpacity>
          <TouchableOpacity style={[cal.toggleBtn, shringarView === "list" && cal.toggleActive]} onPress={() => setShringarView("list")}>
            <Text style={[cal.toggleText, shringarView === "list" && cal.toggleTextActive]}>📋 सूची</Text>
          </TouchableOpacity>
        </View>
      )}

      {/* Results */}
      {tab === "shringar" && shringarView === "calendar" ? (
        isLoading ? (
          <View style={st.centerBox}><ActivityIndicator size="large" color={Colors.primary} /></View>
        ) : (
          <ShringarCalendarView bookings={allItems} refreshing={refreshing} onRefresh={onRefresh} />
        )
      ) : isLoading ? (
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
    flexDirection: "row", alignItems: "center", gap: 4,
    paddingHorizontal: 10, paddingVertical: 6, borderRadius: 18,
    backgroundColor: Colors.white, borderWidth: 1.5, borderColor: Colors.gray[200],
  },
  tabChipText: { fontSize: 11, fontWeight: "600", color: Colors.gray[600] },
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

const cal = StyleSheet.create({
  toggleRow: { flexDirection: "row", marginHorizontal: 16, marginBottom: 8, borderRadius: 10, borderWidth: 1, borderColor: "#C4B5FD", overflow: "hidden" },
  toggleBtn: { flex: 1, paddingVertical: 8, alignItems: "center", backgroundColor: Colors.white },
  toggleActive: { backgroundColor: "#8B5CF6" },
  toggleText: { fontSize: 13, fontWeight: "600", color: Colors.gray[600] },
  toggleTextActive: { color: Colors.white },

  monthHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginHorizontal: 16, marginTop: 4, backgroundColor: "#8B5CF6", borderRadius: 12, paddingVertical: 10, paddingHorizontal: 16 },
  monthArrowText: { fontSize: 16, color: Colors.white, padding: 4 },
  monthTitle: { fontSize: 18, fontWeight: "800", color: Colors.white },

  monthTab: { paddingHorizontal: 12, paddingVertical: 5, borderRadius: 14, backgroundColor: Colors.white, borderWidth: 1, borderColor: "#C4B5FD" },
  monthTabActive: { backgroundColor: "#8B5CF6", borderColor: "#8B5CF6" },
  monthTabText: { fontSize: 11, fontWeight: "600", color: "#8B5CF6" },
  monthTabTextActive: { color: Colors.white },

  weekRow: { flexDirection: "row", paddingHorizontal: 16, marginTop: 4 },
  weekCell: { width: CELL_SIZE, textAlign: "center", fontSize: 11, fontWeight: "700", color: "#8B5CF6", paddingVertical: 4 },

  dateGrid: { flexDirection: "row", flexWrap: "wrap", paddingHorizontal: 16 },
  dateCell: { width: CELL_SIZE, height: CELL_SIZE + 4, alignItems: "center", justifyContent: "center", borderRadius: 8, marginVertical: 1 },
  dateCellText: { fontSize: 13, fontWeight: "600" },
  dateCellSub: { fontSize: 7, color: Colors.gray[600], marginTop: 1 },

  legend: { flexDirection: "row", justifyContent: "center", gap: 12, marginTop: 12, paddingHorizontal: 16 },
  legendItem: { flexDirection: "row", alignItems: "center", gap: 4 },
  legendBox: { width: 14, height: 14, borderRadius: 3, borderWidth: 1.5 },
  legendText: { fontSize: 10, color: Colors.gray[600] },

  modalOverlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.5)", justifyContent: "flex-end" },
  modalContent: { backgroundColor: Colors.white, borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 20, maxHeight: "70%" },
  modalHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 16 },
  modalTitle: { fontSize: 16, fontWeight: "800", color: "#8B5CF6", flex: 1 },
  modalCloseBtn: { marginTop: 16, paddingVertical: 12, borderRadius: 10, backgroundColor: "#8B5CF6", alignItems: "center" },

  slotDetail: { borderWidth: 1.5, borderRadius: 12, padding: 14, marginBottom: 10 },
  slotLabel: { fontSize: 11, fontWeight: "700", color: Colors.gray[500], textTransform: "uppercase", letterSpacing: 0.5, marginBottom: 6 },
})
