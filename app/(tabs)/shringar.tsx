import { useState, useMemo, useCallback } from "react"
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity, TextInput,
  ActivityIndicator, Dimensions, FlatList, RefreshControl, Modal, StatusBar,
} from "react-native"
import { router } from "expo-router"
import { LinearGradient } from "expo-linear-gradient"
import { useQuery } from "@tanstack/react-query"
import api from "@/lib/api"
import { Colors } from "@/constants/Colors"

const { width } = Dimensions.get("window")
const CELL_SIZE = (width - 32 - 12) / 7
const fmt = (n: number) => `₹${n.toLocaleString("hi-IN")}`

const MONTHS = ["जनवरी","फ़रवरी","मार्च","अप्रैल","मई","जून","जुलाई","अगस्त","सितंबर","अक्टूबर","नवंबर","दिसंबर"]
const WEEKDAYS = ["रवि","सोम","मंगल","बुध","गुरु","शुक्र","शनि"]
const WEEKDAYS_LONG = ["रविवार","सोमवार","मंगलवार","बुधवार","गुरुवार","शुक्रवार","शनिवार"]
const MONTHS_AHEAD = 12

const pad = (n: number) => String(n).padStart(2, "0")
const ymd = (y: number, m: number, d: number) => `${y}-${pad(m + 1)}-${pad(d)}`
const parts = (s: string) => s.split("-").map(Number) as [number, number, number]

function prettyDate(s: string) {
  const [y, m, d] = parts(s)
  return `${d} ${MONTHS[m - 1]} ${y}`
}
function longLabel(s: string) {
  const [y, m, d] = parts(s)
  const wd = new Date(Date.UTC(y, m - 1, d)).getUTCDay()
  return `${d} ${MONTHS[m - 1]} ${y} (${WEEKDAYS_LONG[wd]})`
}

const todayIST = () => {
  const d = new Date()
  const off = d.getTimezoneOffset()
  const ist = new Date(d.getTime() + (330 + off) * 60000)
  return `${ist.getFullYear()}-${pad(ist.getMonth() + 1)}-${pad(ist.getDate())}`
}

const SLOT_LABELS: Record<string, string> = { pratah: "प्रातः दर्शन", madhyantar: "मध्यान्तर" }
const STATUS_INFO: Record<string, { label: string; color: string; bg: string }> = {
  pending:   { label: "प्रतीक्षा", color: "#D97706", bg: "#FEF3C7" },
  confirmed: { label: "सफल",     color: "#059669", bg: "#DEF7EC" },
  blocked:   { label: "बंद",     color: "#6B7280", bg: "#F3F4F6" },
  cancelled: { label: "रद्द",    color: "#DC2626", bg: "#FEE2E2" },
}
const PAY_STATUS: Record<string, { label: string; color: string; bg: string }> = {
  PAID:    { label: "भुगतान सफल",  color: "#059669", bg: "#DEF7EC" },
  PENDING: { label: "भुगतान बाकी", color: "#D97706", bg: "#FEF3C7" },
  FAILED:  { label: "भुगतान असफल", color: "#DC2626", bg: "#FEE2E2" },
}
const PAY_LABEL: Record<string, string> = {
  CASH: "नकद", UPI: "UPI", POS_CARD: "POS कार्ड", POS: "POS/कार्ड",
  CHEQUE: "चेक", DD: "डिमांड ड्राफ्ट", OTHER: "अन्य",
}
const SOURCE_LABEL: Record<string, string> = { website: "वेबसाइट", admin: "एडमिन", counter: "काउंटर" }

type Booking = {
  id: string; date: string; slot: string | null; name: string
  phone: string | null; email: string | null; status: string
  amount: number | null; paymentStatus: string | null
  paymentMethod: string | null; source: string
  staffName?: string | null; note?: string | null
  orderId?: string | null; createdAt: string
}

type ViewMode = "calendar" | "list"

function fmtDate(d: string | undefined | null) {
  if (!d) return ""
  try {
    const dt = new Date(d)
    return dt.toLocaleDateString("hi-IN", { day: "numeric", month: "short", year: "numeric" }) +
      " " + dt.toLocaleTimeString("hi-IN", { hour: "2-digit", minute: "2-digit" })
  } catch { return d }
}

export default function ShringarScreen() {
  const today = todayIST()
  const [view, setView] = useState<ViewMode>("calendar")
  const [monthIdx, setMonthIdx] = useState(0)
  const [search, setSearch] = useState("")
  const [selectedDate, setSelectedDate] = useState("")
  const [refreshing, setRefreshing] = useState(false)

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["shringar-admin-bookings"],
    queryFn: async () => {
      const res = await api.get("/shringar/admin/bookings")
      return res.data as { data: Booking[]; window?: { from: string; to: string } }
    },
  })

  const bookings: Booking[] = data?.data || []
  const active = useMemo(() => bookings.filter(b => b.status !== "cancelled"), [bookings])
  const byDate = useMemo(() => {
    const m = new Map<string, Booking[]>()
    for (const b of active) {
      const list = m.get(b.date) || []
      list.push(b)
      m.set(b.date, list)
    }
    return m
  }, [active])

  const upcoming = useMemo(() => active.filter(b => b.date >= today), [active, today])
  const counts = useMemo(() => ({
    paid: upcoming.filter(b => b.paymentStatus === "PAID").length,
    pending: upcoming.filter(b => b.status === "pending").length,
    confirmed: upcoming.filter(b => b.status === "confirmed").length,
    blocked: upcoming.filter(b => b.status === "blocked").length,
  }), [upcoming])

  const months = useMemo(() => {
    const [y, m] = today.split("-").map(Number)
    return Array.from({ length: MONTHS_AHEAD + 1 }, (_, i) => {
      const d = new Date(Date.UTC(y, m - 1 + i, 1))
      return { y: d.getUTCFullYear(), m: d.getUTCMonth() }
    })
  }, [today])

  const listRows = useMemo(() => {
    const needle = search.trim().toLowerCase()
    return active
      .filter(b => b.date >= today)
      .filter(b => !needle || `${b.name} ${b.phone || ""}`.toLowerCase().includes(needle))
      .sort((a, b) => a.date.localeCompare(b.date))
  }, [active, search, today])

  const onRefresh = useCallback(async () => {
    setRefreshing(true)
    await refetch()
    setRefreshing(false)
  }, [refetch])

  const dateBookings = useMemo(() => byDate.get(selectedDate) || [], [byDate, selectedDate])

  const Header = () => (
    <LinearGradient colors={[Colors.gradient.start, Colors.gradient.end]} style={st.header} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }}>
      <TouchableOpacity onPress={() => router.back()} activeOpacity={0.7}>
        <Text style={{ fontSize: 14, color: Colors.white, fontWeight: "700" }}>← वापस</Text>
      </TouchableOpacity>
      <Text style={st.headerTitle}>श्रृंगार बुकिंग</Text>
      <View style={{ width: 50 }} />
    </LinearGradient>
  )

  if (isLoading) {
    return (
      <View style={st.root}>
        <Header />
        <View style={st.centerBox}>
          <ActivityIndicator size="large" color={Colors.primary} />
          <Text style={st.loadingText}>डेटा लोड हो रहा है…</Text>
        </View>
      </View>
    )
  }
  if (isError) {
    return (
      <View style={st.root}>
        <Header />
        <View style={st.centerBox}>
          <Text style={st.errorText}>डेटा लोड करने में त्रुटि</Text>
          <TouchableOpacity style={st.retryBtn} onPress={() => refetch()}>
            <Text style={st.retryBtnText}>पुनः प्रयास</Text>
          </TouchableOpacity>
        </View>
      </View>
    )
  }

  const statsData = [
    { label: "भुगतान सफल", count: counts.paid, color: "#059669", bg: "#DEF7EC" },
    { label: "प्रतीक्षा", count: counts.pending, color: "#D97706", bg: "#FEF3C7" },
    { label: "सफल", count: counts.confirmed, color: "#2563EB", bg: "#DBEAFE" },
    { label: "बंद तिथियाँ", count: counts.blocked, color: "#6B7280", bg: "#F3F4F6" },
  ]

  const cur = months[monthIdx] || months[0]
  const firstWd = new Date(Date.UTC(cur.y, cur.m, 1)).getUTCDay()
  const daysInMonth = new Date(Date.UTC(cur.y, cur.m + 1, 0)).getUTCDate()
  const blanks = Array.from({ length: firstWd }, () => null)
  const days = Array.from({ length: daysInMonth }, (_, i) => i + 1)

  const ViewToggle = () => (
    <View style={st.toggleRow}>
      <TouchableOpacity
        style={[st.toggleBtn, view === "calendar" && st.toggleActive]}
        onPress={() => setView("calendar")}
      >
        <Text style={[st.toggleText, view === "calendar" && st.toggleTextActive]}>📅 कैलेंडर</Text>
      </TouchableOpacity>
      <TouchableOpacity
        style={[st.toggleBtn, view === "list" && st.toggleActive]}
        onPress={() => setView("list")}
      >
        <Text style={[st.toggleText, view === "list" && st.toggleTextActive]}>📋 सूची</Text>
      </TouchableOpacity>
    </View>
  )

  return (
    <View style={st.root}>
      <Header />

      {view === "calendar" ? (
        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={{ paddingBottom: 20 }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={Colors.primary} />}
        >
          {/* Stats */}
          <View style={st.statsRow}>
            {statsData.map(s => (
              <View key={s.label} style={[st.statCard, { backgroundColor: s.bg }]}>
                <Text style={[st.statCount, { color: s.color }]}>{s.count}</Text>
                <Text style={st.statLabel}>{s.label}</Text>
                <Text style={st.statSub}>(आगामी)</Text>
              </View>
            ))}
          </View>

          <ViewToggle />

          {/* Month Navigation */}
          <View style={st.monthHeader}>
            <TouchableOpacity onPress={() => setMonthIdx(i => Math.max(0, i - 1))} disabled={monthIdx === 0} style={st.monthArrow}>
              <Text style={[st.monthArrowText, monthIdx === 0 && { opacity: 0.3 }]}>◀</Text>
            </TouchableOpacity>
            <Text style={st.monthTitle}>{MONTHS[cur.m]} {cur.y}</Text>
            <TouchableOpacity onPress={() => setMonthIdx(i => Math.min(months.length - 1, i + 1))} disabled={monthIdx === months.length - 1} style={st.monthArrow}>
              <Text style={[st.monthArrowText, monthIdx === months.length - 1 && { opacity: 0.3 }]}>▶</Text>
            </TouchableOpacity>
          </View>

          {/* Month Tabs */}
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={st.monthTabs}>
            {months.map((mo, i) => (
              <TouchableOpacity key={`${mo.y}-${mo.m}`} style={[st.monthTab, i === monthIdx && st.monthTabActive]} onPress={() => setMonthIdx(i)}>
                <Text style={[st.monthTabText, i === monthIdx && st.monthTabTextActive]}>
                  {MONTHS[mo.m].slice(0, 3)}
                </Text>
              </TouchableOpacity>
            ))}
          </ScrollView>

          {/* Weekday Headers */}
          <View style={st.weekRow}>
            {WEEKDAYS.map(w => <Text key={w} style={st.weekCell}>{w}</Text>)}
          </View>

          {/* Date Grid */}
          <View style={st.dateGrid}>
            {blanks.map((_, i) => <View key={`b${i}`} style={st.dateCell} />)}
            {days.map(d => {
              const date = ymd(cur.y, cur.m, d)
              const list = byDate.get(date) || []
              const past = date < today
              const hasBookings = list.length > 0
              const bothSlots = list.length >= 2
              const isBlocked = list.length > 0 && list.every(b => b.status === "blocked")
              const hasPaid = list.some(b => b.paymentStatus === "PAID")

              let cellStyle = st.dateEmpty
              let textStyle = st.dateEmptyText
              if (past && !hasBookings) {
                cellStyle = st.datePast
                textStyle = st.datePastText
              } else if (isBlocked) {
                cellStyle = st.dateBlocked
                textStyle = st.dateBlockedText
              } else if (bothSlots) {
                cellStyle = st.dateFull
                textStyle = st.dateFullText
              } else if (hasBookings) {
                cellStyle = hasPaid ? st.dateConfirmed : st.datePending
                textStyle = hasPaid ? st.dateConfirmedText : st.datePendingText
              }

              return (
                <TouchableOpacity
                  key={date}
                  style={[st.dateCell, cellStyle]}
                  onPress={() => hasBookings && setSelectedDate(date)}
                  activeOpacity={hasBookings ? 0.7 : 1}
                >
                  <Text style={[st.dateCellText, textStyle]}>{d}</Text>
                  {hasBookings && (
                    <Text style={st.dateCellSub}>
                      {isBlocked ? "बंद" : list.length === 1 ? list[0].name.slice(0, 4) : `${list.length} बुकिंग`}
                    </Text>
                  )}
                </TouchableOpacity>
              )
            })}
          </View>

          {/* Legend */}
          <View style={st.legend}>
            <View style={st.legendItem}>
              <View style={[st.legendBox, { backgroundColor: "#DEF7EC", borderColor: "#86EFAC" }]} />
              <Text style={st.legendText}>सफल</Text>
            </View>
            <View style={st.legendItem}>
              <View style={[st.legendBox, { backgroundColor: "#FEF3C7", borderColor: "#FCD34D" }]} />
              <Text style={st.legendText}>प्रतीक्षा</Text>
            </View>
            <View style={st.legendItem}>
              <View style={[st.legendBox, { backgroundColor: "#FFF7ED", borderColor: "#FDBA74" }]} />
              <Text style={st.legendText}>दोनों स्लॉट</Text>
            </View>
            <View style={st.legendItem}>
              <View style={[st.legendBox, { backgroundColor: "#F3F4F6", borderColor: "#D1D5DB" }]} />
              <Text style={st.legendText}>बंद</Text>
            </View>
          </View>
        </ScrollView>
      ) : (
        /* ── List View ── */
        <View style={{ flex: 1 }}>
          <ViewToggle />

          {/* Search */}
          <View style={st.searchWrap}>
            <Text style={{ fontSize: 14, color: Colors.primary }}>🔍</Text>
            <TextInput
              style={st.searchInput}
              placeholder="नाम या मोबाइल से खोजें..."
              placeholderTextColor={Colors.gray[400]}
              value={search}
              onChangeText={setSearch}
            />
            {search.length > 0 && (
              <TouchableOpacity onPress={() => setSearch("")}>
                <Text style={{ color: Colors.gray[400], fontSize: 16 }}>✕</Text>
              </TouchableOpacity>
            )}
          </View>

          <Text style={st.listCount}>{listRows.length} आगामी बुकिंग</Text>

          {listRows.length === 0 ? (
            <View style={st.centerBox}>
              <Text style={{ fontSize: 40, marginBottom: 12 }}>✨</Text>
              <Text style={st.emptyTitle}>कोई बुकिंग नहीं</Text>
              <Text style={st.emptySub}>
                {search ? `"${search}" से कोई परिणाम नहीं मिला` : "कोई आगामी श्रृंगार बुकिंग नहीं है"}
              </Text>
            </View>
          ) : (
            <FlatList
              data={listRows}
              keyExtractor={item => item.id}
              renderItem={({ item }) => <BookingCard item={item} />}
              contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 20, paddingTop: 4 }}
              refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={Colors.primary} />}
            />
          )}
        </View>
      )}

      {/* Date Detail Modal */}
      <Modal visible={!!selectedDate} animationType="slide" transparent onRequestClose={() => setSelectedDate("")}>
        <View style={st.modalOverlay}>
          <View style={st.modalContent}>
            <View style={st.modalHeader}>
              <Text style={st.modalTitle}>{selectedDate ? longLabel(selectedDate) : ""}</Text>
              <TouchableOpacity onPress={() => setSelectedDate("")} style={st.modalClose}>
                <Text style={{ fontSize: 18, color: Colors.gray[500] }}>✕</Text>
              </TouchableOpacity>
            </View>

            <ScrollView style={{ maxHeight: 400 }}>
              {(["pratah", "madhyantar"] as const).map(slotKey => {
                const booking = dateBookings.find(b => b.slot === slotKey)
                const si = STATUS_INFO[booking?.status || ""] || null
                const ps = booking?.paymentStatus ? PAY_STATUS[booking.paymentStatus] : null
                return (
                  <View
                    key={slotKey}
                    style={[
                      st.slotDetail,
                      booking
                        ? booking.status === "blocked"
                          ? { borderColor: "#D1D5DB", backgroundColor: "#F9FAFB" }
                          : booking.paymentStatus === "PAID"
                            ? { borderColor: "#86EFAC", backgroundColor: "#F0FDF4" }
                            : { borderColor: "#FDBA74", backgroundColor: "#FFF7ED" }
                        : { borderColor: "#D1D5DB", borderWidth: 1.5, backgroundColor: "#FAFAFA" },
                    ]}
                  >
                    <Text style={st.slotDetailLabel}>{SLOT_LABELS[slotKey]}</Text>
                    {booking ? (
                      <View>
                        <Text style={st.slotDetailName}>
                          {booking.status === "blocked" ? "बंद" : booking.name}
                        </Text>
                        {booking.phone && <Text style={st.slotDetailPhone}>{booking.phone}</Text>}
                        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 6 }}>
                          {si && (
                            <View style={[st.badge, { backgroundColor: si.bg }]}>
                              <Text style={[st.badgeText, { color: si.color }]}>{si.label}</Text>
                            </View>
                          )}
                          {ps && (
                            <View style={[st.badge, { backgroundColor: ps.bg }]}>
                              <Text style={[st.badgeText, { color: ps.color }]}>{ps.label}</Text>
                            </View>
                          )}
                          {booking.amount != null && (
                            <Text style={st.slotDetailAmt}>{fmt(booking.amount)}</Text>
                          )}
                        </View>
                        {booking.paymentMethod && (
                          <Text style={st.slotDetailSource}>
                            भुगतान: {PAY_LABEL[booking.paymentMethod] || booking.paymentMethod}
                          </Text>
                        )}
                        <Text style={st.slotDetailSource}>
                          {booking.staffName && booking.source === "admin"
                            ? `एडमिन (${booking.staffName})`
                            : SOURCE_LABEL[booking.source] || booking.source}
                        </Text>
                      </View>
                    ) : (
                      <Text style={st.slotEmpty}>खाली</Text>
                    )}
                  </View>
                )
              })}
            </ScrollView>

            <TouchableOpacity style={st.modalCloseBtn} onPress={() => setSelectedDate("")}>
              <Text style={st.modalCloseBtnText}>बंद करें</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  )
}

function BookingCard({ item }: { item: Booking }) {
  const si = STATUS_INFO[item.status] || STATUS_INFO.pending
  const ps = item.paymentStatus ? PAY_STATUS[item.paymentStatus] : null
  return (
    <View style={[st.card, { borderLeftColor: item.status === "blocked" ? "#9CA3AF" : "#8B5CF6" }]}>
      <View style={st.cardTop}>
        <View style={{ flex: 1 }}>
          <Text style={st.cardName}>{item.status === "blocked" ? "बंद" : item.name}</Text>
          {item.phone && <Text style={st.cardPhone}>{item.phone}</Text>}
        </View>
        {item.amount != null && <Text style={st.cardAmt}>{fmt(item.amount)}</Text>}
      </View>
      <View style={st.detailRow}>
        <Text style={st.detailIcon}>📅</Text>
        <Text style={st.detailText}>{prettyDate(item.date)}</Text>
        {item.slot && (
          <>
            <Text style={st.detailSep}>·</Text>
            <Text style={st.detailText}>{SLOT_LABELS[item.slot] || item.slot}</Text>
          </>
        )}
      </View>
      <View style={st.cardBottom}>
        <View style={[st.badge, { backgroundColor: si.bg }]}>
          <Text style={[st.badgeText, { color: si.color }]}>{si.label}</Text>
        </View>
        {ps && (
          <View style={[st.badge, { backgroundColor: ps.bg }]}>
            <Text style={[st.badgeText, { color: ps.color }]}>{ps.label}</Text>
          </View>
        )}
        {item.paymentMethod && (
          <View style={[st.badge, { backgroundColor: "#DBEAFE" }]}>
            <Text style={[st.badgeText, { color: "#2563EB" }]}>{PAY_LABEL[item.paymentMethod] || item.paymentMethod}</Text>
          </View>
        )}
        <Text style={st.cardDate}>{fmtDate(item.createdAt)}</Text>
      </View>
    </View>
  )
}

const st = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#FAFAFA" },

  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 16, paddingTop: (StatusBar.currentHeight || 44) + 6, paddingBottom: 14 },
  headerTitle: { fontSize: 17, fontWeight: "800", color: Colors.white },

  centerBox: { flex: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: 32 },
  loadingText: { fontSize: 14, color: Colors.gray[500], marginTop: 12 },
  errorText: { fontSize: 15, fontWeight: "600", color: "#DC2626", marginBottom: 12 },
  retryBtn: { paddingHorizontal: 20, paddingVertical: 10, borderRadius: 10, backgroundColor: Colors.primary },
  retryBtnText: { fontSize: 14, fontWeight: "600", color: Colors.white },

  // Stats
  statsRow: { flexDirection: "row", paddingHorizontal: 12, paddingTop: 12, gap: 6 },
  statCard: { flex: 1, borderRadius: 10, paddingVertical: 10, alignItems: "center" },
  statCount: { fontSize: 20, fontWeight: "800" },
  statLabel: { fontSize: 10, fontWeight: "600", color: Colors.gray[600], marginTop: 2 },
  statSub: { fontSize: 8, color: Colors.gray[400] },

  // View toggle
  toggleRow: { flexDirection: "row", marginHorizontal: 16, marginTop: 12, borderRadius: 10, borderWidth: 1, borderColor: "#FFE0B2", overflow: "hidden" },
  toggleBtn: { flex: 1, paddingVertical: 8, alignItems: "center", backgroundColor: Colors.white },
  toggleActive: { backgroundColor: Colors.primary },
  toggleText: { fontSize: 13, fontWeight: "600", color: Colors.gray[600] },
  toggleTextActive: { color: Colors.white },

  // Month
  monthHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginHorizontal: 16, marginTop: 12, backgroundColor: Colors.primary, borderRadius: 12, paddingVertical: 10, paddingHorizontal: 16 },
  monthArrow: { padding: 4 },
  monthArrowText: { fontSize: 16, color: Colors.white },
  monthTitle: { fontSize: 18, fontWeight: "800", color: Colors.white },

  monthTabs: { paddingHorizontal: 16, paddingVertical: 8, gap: 6 },
  monthTab: { paddingHorizontal: 12, paddingVertical: 5, borderRadius: 14, backgroundColor: Colors.white, borderWidth: 1, borderColor: "#FFE0B2" },
  monthTabActive: { backgroundColor: Colors.primary, borderColor: Colors.primary },
  monthTabText: { fontSize: 11, fontWeight: "600", color: Colors.primary },
  monthTabTextActive: { color: Colors.white },

  // Calendar grid
  weekRow: { flexDirection: "row", paddingHorizontal: 16, marginTop: 4 },
  weekCell: { width: CELL_SIZE, textAlign: "center", fontSize: 11, fontWeight: "700", color: Colors.primary, paddingVertical: 4 },

  dateGrid: { flexDirection: "row", flexWrap: "wrap", paddingHorizontal: 16 },
  dateCell: { width: CELL_SIZE, height: CELL_SIZE + 4, alignItems: "center", justifyContent: "center", borderRadius: 8, marginVertical: 1 },
  dateCellText: { fontSize: 13, fontWeight: "600" },
  dateCellSub: { fontSize: 7, color: Colors.gray[600], marginTop: 1 },

  dateEmpty: { borderWidth: 1, borderColor: Colors.gray[200], backgroundColor: Colors.white },
  dateEmptyText: { color: Colors.gray[700] },
  datePast: { borderWidth: 0, borderColor: "transparent", backgroundColor: "transparent" },
  datePastText: { color: Colors.gray[300] },
  dateConfirmed: { backgroundColor: "#DEF7EC", borderWidth: 1.5, borderColor: "#86EFAC" },
  dateConfirmedText: { color: "#166534" },
  datePending: { backgroundColor: "#FEF3C7", borderWidth: 1.5, borderColor: "#FCD34D" },
  datePendingText: { color: "#92400E" },
  dateFull: { backgroundColor: "#FFF7ED", borderWidth: 1.5, borderColor: "#FDBA74" },
  dateFullText: { color: "#C2410C" },
  dateBlocked: { backgroundColor: "#F3F4F6", borderWidth: 1.5, borderColor: "#D1D5DB" },
  dateBlockedText: { color: "#6B7280" },

  // Legend
  legend: { flexDirection: "row", justifyContent: "center", gap: 12, marginTop: 12, flexWrap: "wrap", paddingHorizontal: 16 },
  legendItem: { flexDirection: "row", alignItems: "center", gap: 4 },
  legendBox: { width: 14, height: 14, borderRadius: 3, borderWidth: 1.5 },
  legendText: { fontSize: 10, color: Colors.gray[600] },

  // List view
  searchWrap: {
    flexDirection: "row", alignItems: "center", marginHorizontal: 16, marginTop: 8, marginBottom: 6,
    backgroundColor: Colors.white, borderRadius: 12, paddingHorizontal: 14,
    borderWidth: 1, borderColor: Colors.gray[200], height: 42,
  },
  searchInput: { flex: 1, marginLeft: 8, fontSize: 14, color: Colors.black },
  listCount: { fontSize: 12, color: Colors.gray[500], marginLeft: 20, marginBottom: 4 },
  emptyTitle: { fontSize: 16, fontWeight: "700", color: Colors.gray[600], marginBottom: 4 },
  emptySub: { fontSize: 13, color: Colors.gray[400], textAlign: "center" },

  // Booking card
  card: {
    backgroundColor: Colors.white, borderRadius: 14, padding: 14, marginBottom: 10,
    borderWidth: 1, borderColor: Colors.gray[100], borderLeftWidth: 4,
  },
  cardTop: { flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", marginBottom: 6 },
  cardName: { fontSize: 15, fontWeight: "700", color: Colors.black },
  cardPhone: { fontSize: 12, color: Colors.gray[400], marginTop: 2 },
  cardAmt: { fontSize: 16, fontWeight: "800", color: Colors.primary },
  detailRow: { flexDirection: "row", alignItems: "center", gap: 4, marginBottom: 8 },
  detailIcon: { fontSize: 12 },
  detailText: { fontSize: 12, color: Colors.gray[600] },
  detailSep: { fontSize: 12, color: Colors.gray[300], marginHorizontal: 2 },
  cardBottom: { flexDirection: "row", alignItems: "center", gap: 6, flexWrap: "wrap" },
  cardDate: { fontSize: 11, color: Colors.gray[400], marginLeft: "auto" },

  // Badge
  badge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 },
  badgeText: { fontSize: 10, fontWeight: "700" },

  // Date detail modal
  modalOverlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.5)", justifyContent: "flex-end" },
  modalContent: { backgroundColor: Colors.white, borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 20, maxHeight: "70%" },
  modalHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 16 },
  modalTitle: { fontSize: 16, fontWeight: "800", color: Colors.primary, flex: 1 },
  modalClose: { padding: 4 },
  modalCloseBtn: { marginTop: 16, paddingVertical: 12, borderRadius: 10, backgroundColor: Colors.primary, alignItems: "center" },
  modalCloseBtnText: { fontSize: 14, fontWeight: "700", color: Colors.white },

  slotDetail: { borderWidth: 1.5, borderRadius: 12, padding: 14, marginBottom: 10 },
  slotDetailLabel: { fontSize: 11, fontWeight: "700", color: Colors.gray[500], textTransform: "uppercase", letterSpacing: 0.5, marginBottom: 6 },
  slotDetailName: { fontSize: 15, fontWeight: "700", color: Colors.black },
  slotDetailPhone: { fontSize: 12, color: Colors.gray[500], marginTop: 2 },
  slotDetailAmt: { fontSize: 12, fontWeight: "700", color: "#059669" },
  slotDetailSource: { fontSize: 11, color: Colors.gray[400], marginTop: 4 },
  slotEmpty: { fontSize: 13, color: Colors.gray[400], textAlign: "center", paddingVertical: 8 },
})
