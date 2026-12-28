import { useState, useMemo, useCallback, useRef } from "react"
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity, TextInput,
  ActivityIndicator, Dimensions, FlatList, RefreshControl, Modal, StatusBar,
  KeyboardAvoidingView, Platform,
} from "react-native"
import { router } from "expo-router"
import { LinearGradient } from "expo-linear-gradient"
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query"
import api from "@/lib/api"
import { Colors } from "@/constants/Colors"
import Toast from "react-native-toast-message"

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
  const [bookingInit, setBookingInit] = useState<{ date: string; slot: string } | null>(null)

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
              const allConfirmed = list.every(b => b.status === "confirmed" || b.paymentStatus === "PAID")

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
                cellStyle = allConfirmed ? st.dateConfirmed : st.datePending
                textStyle = allConfirmed ? st.dateConfirmedText : st.datePendingText
              }

              return (
                <TouchableOpacity
                  key={date}
                  style={[st.dateCell, cellStyle]}
                  onPress={() => !past && setSelectedDate(date)}
                  activeOpacity={past ? 1 : 0.7}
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
                      <View style={{ alignItems: "center", paddingVertical: 4 }}>
                        <Text style={st.slotEmpty}>खाली</Text>
                        <TouchableOpacity
                          style={{ marginTop: 8, backgroundColor: Colors.primary, paddingHorizontal: 16, paddingVertical: 8, borderRadius: 8 }}
                          onPress={() => { setSelectedDate(""); setBookingInit({ date: selectedDate, slot: slotKey }) }}
                          activeOpacity={0.8}
                        >
                          <Text style={{ color: Colors.white, fontWeight: "700", fontSize: 13 }}>बुक करें</Text>
                        </TouchableOpacity>
                      </View>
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

      {/* Booking Wizard Modal */}
      <Modal visible={!!bookingInit} animationType="slide" onRequestClose={() => setBookingInit(null)}>
        {bookingInit && (
          <BookingWizard
            onClose={() => setBookingInit(null)}
            onSuccess={() => { setBookingInit(null); refetch() }}
            initialDate={bookingInit.date}
            initialSlot={bookingInit.slot}
          />
        )}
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

// ════════════════════════════════════════════
//   BOOKING WIZARD (Full-screen modal)
// ════════════════════════════════════════════

type SlotKey = "pratah" | "madhyantar"
type ShringarTypeInfo = { label: string; amount: number }
type ShringarInfo = {
  data: { from: string; to: string; booked: Record<string, string[]> }
  slots: SlotKey[]
  slotLabels: Record<string, string>
  amount: number
  shringarTypes: Record<string, ShringarTypeInfo>
}

type WizardStep = "SELECT_DATE" | "SELECT_SLOT" | "SELECT_TYPE" | "DEVOTEE" | "PAYMENT" | "CONFIRMATION"

const SLOT_INFO: Record<SlotKey, { label: string; icon: string; time: string }> = {
  pratah: { label: "प्रातः दर्शन श्रृंगार", icon: "🌅", time: "सुबह" },
  madhyantar: { label: "मध्यान्तर श्रृंगार", icon: "🌇", time: "दोपहर" },
}
const PAYMENT_METHODS = [
  { key: "CASH", label: "नकद", icon: "💵" },
  { key: "UPI", label: "UPI", icon: "📱" },
  { key: "POS_CARD", label: "POS कार्ड", icon: "💳" },
  { key: "CHEQUE", label: "चेक", icon: "📄" },
  { key: "DD", label: "डिमांड ड्राफ्ट", icon: "🏛️" },
  { key: "OTHER", label: "अन्य", icon: "⋯" },
]

function BookingWizard({ onClose, onSuccess, initialDate, initialSlot }: { onClose: () => void; onSuccess: () => void; initialDate?: string; initialSlot?: string }) {
  const queryClient = useQueryClient()
  const scrollRef = useRef<any>(null)

  const [step, setStep] = useState<WizardStep>(initialDate && initialSlot ? "SELECT_TYPE" : "SELECT_DATE")
  const [monthIdx, setMonthIdx] = useState(0)
  const [selectedDate, setSelectedDate] = useState(initialDate || "")
  const [selectedSlot, setSelectedSlot] = useState(initialSlot || "")
  const [shringarType, setShringarType] = useState("")
  const [name, setName] = useState("")
  const [phone, setPhone] = useState("")
  const [email, setEmail] = useState("")
  const [paymentMethod, setPaymentMethod] = useState("")
  const [paymentStatus, setPaymentStatus] = useState("")
  const [transactionRef, setTransactionRef] = useState("")

  const { data: info, isLoading, isError, refetch } = useQuery({
    queryKey: ["shringar-availability"],
    queryFn: async () => {
      const res = await api.get("/shringar/counter/availability")
      return res.data as ShringarInfo
    },
  })

  const createBooking = useMutation({
    mutationFn: async (payload: any) => {
      const res = await api.post("/shringar/counter/bookings", payload)
      return res.data
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["shringar-availability"] })
      queryClient.invalidateQueries({ queryKey: ["shringar-admin-bookings"] })
    },
  })

  const shringarTypes = info?.shringarTypes || {
    with_sadi: { label: "साड़ी सहित श्रृंगार", amount: 2100 },
    without_sadi: { label: "निजी साड़ी श्रृंगार", amount: 1100 },
  }
  const slotLabels = info?.slotLabels || { pratah: "प्रातः दर्शन श्रृंगार", madhyantar: "मध्यान्तर श्रृंगार" }
  const amount = shringarType && shringarTypes[shringarType] ? shringarTypes[shringarType].amount : (info?.amount || 2100)

  const months = useMemo(() => {
    if (!info?.data) return []
    const [y, m] = parts(info.data.from)
    return Array.from({ length: 6 }, (_, i) => {
      const d = new Date(Date.UTC(y, m - 1 + i, 1))
      return { y: d.getUTCFullYear(), m: d.getUTCMonth() }
    })
  }, [info?.data])

  const freeSlots = useCallback((date: string): SlotKey[] => {
    if (!info?.data || date <= info.data.from || date > info.data.to) return []
    const taken = info.data.booked[date] || []
    return (["pratah", "madhyantar"] as SlotKey[]).filter(s => !taken.includes(s))
  }, [info?.data])

  const goTo = (s: WizardStep) => { setStep(s); scrollRef.current?.scrollTo({ y: 0, animated: true }) }

  const handleDateClick = (date: string) => {
    const free = freeSlots(date)
    if (free.length === 0) return
    setSelectedDate(date)
    goTo("SELECT_SLOT")
  }

  const handleSlotSelect = (slot: SlotKey) => {
    setSelectedSlot(slot)
    goTo("SELECT_TYPE")
  }

  const handleDevoteeSubmit = () => {
    if (!name.trim() || name.trim().length < 2) {
      Toast.show({ type: "error", text1: "भक्त का नाम दें", topOffset: 60 }); return
    }
    const cleanPhone = phone.replace(/\D/g, "")
    if (cleanPhone.length !== 10) {
      Toast.show({ type: "error", text1: "10 अंकों का मोबाइल नंबर दें", topOffset: 60 }); return
    }
    goTo("PAYMENT")
  }

  const handlePaymentSubmit = async () => {
    if (!paymentMethod) {
      Toast.show({ type: "error", text1: "भुगतान का तरीका चुनें", topOffset: 60 }); return
    }
    try {
      await createBooking.mutateAsync({
        date: selectedDate,
        slot: selectedSlot,
        name: name.trim(),
        phone: phone.replace(/\D/g, ""),
        email: email.trim() || undefined,
        paymentMethod,
        paymentStatus: paymentStatus || "PENDING",
        transactionRef: transactionRef || undefined,
        shringarType: shringarType || undefined,
      })
      goTo("CONFIRMATION")
      Toast.show({ type: "success", text1: "श्रृंगार बुकिंग सफल!", topOffset: 60 })
    } catch (err: any) {
      Toast.show({ type: "error", text1: "बुकिंग विफल", text2: err?.response?.data?.message || err?.message, topOffset: 60 })
    }
  }

  const WizHeader = () => (
    <LinearGradient colors={[Colors.gradient.start, Colors.gradient.end]} style={st.header} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }}>
      <TouchableOpacity onPress={onClose}>
        <Text style={{ fontSize: 14, color: Colors.white, fontWeight: "700" }}>✕ बंद</Text>
      </TouchableOpacity>
      <Text style={st.headerTitle}>नई श्रृंगार बुकिंग</Text>
      <View style={{ width: 50 }} />
    </LinearGradient>
  )

  const BottomButtons = ({ onBack, onNext, nextLabel, disabled, loading }: {
    onBack: () => void; onNext: () => void; nextLabel: string; disabled?: boolean; loading?: boolean
  }) => (
    <View style={wz.bottomBar}>
      <TouchableOpacity style={wz.backBtn} onPress={onBack}>
        <Text style={wz.backBtnText}>← पीछे</Text>
      </TouchableOpacity>
      <TouchableOpacity
        activeOpacity={0.85} style={[{ flex: 1 }, disabled && { opacity: 0.5 }]}
        onPress={onNext} disabled={disabled}
      >
        <LinearGradient colors={[Colors.gradient.start, Colors.gradient.end]} style={wz.forwardBtn} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }}>
          {loading ? <ActivityIndicator color="#fff" /> : <Text style={wz.forwardBtnText}>{nextLabel}</Text>}
        </LinearGradient>
      </TouchableOpacity>
    </View>
  )

  if (isLoading) {
    return (
      <View style={st.root}>
        <WizHeader />
        <View style={st.centerBox}><ActivityIndicator size="large" color={Colors.primary} /><Text style={st.loadingText}>कैलेंडर लोड हो रहा है…</Text></View>
      </View>
    )
  }
  if (isError || !info?.data) {
    return (
      <View style={st.root}>
        <WizHeader />
        <View style={st.centerBox}>
          <Text style={st.errorText}>डेटा लोड नहीं हुआ</Text>
          <TouchableOpacity style={st.retryBtn} onPress={() => refetch()}><Text style={st.retryBtnText}>पुनः प्रयास</Text></TouchableOpacity>
        </View>
      </View>
    )
  }

  // ── STEP 1: Calendar ──
  if (step === "SELECT_DATE") {
    if (months.length === 0) {
      return <View style={st.root}><WizHeader /><View style={st.centerBox}><Text style={{ color: Colors.gray[400] }}>कोई तिथि उपलब्ध नहीं</Text></View></View>
    }
    const cur = months[monthIdx]
    const firstWd = new Date(Date.UTC(cur.y, cur.m, 1)).getUTCDay()
    const daysInMonth = new Date(Date.UTC(cur.y, cur.m + 1, 0)).getUTCDate()
    const blanksArr = Array.from({ length: firstWd }, () => null)
    const daysArr = Array.from({ length: daysInMonth }, (_, i) => i + 1)

    return (
      <View style={st.root}>
        <WizHeader />
        <ScrollView ref={scrollRef} style={{ flex: 1 }} contentContainerStyle={{ paddingBottom: 20 }}>
          <View style={wz.titleRow}>
            <Text style={{ fontSize: 20 }}>📅</Text>
            <Text style={wz.titleText}>तिथि चुनें</Text>
            <View style={wz.priceBadge}>
              <Text style={wz.priceBadgeText}>{fmt(shringarTypes.without_sadi?.amount || 1100)} — {fmt(shringarTypes.with_sadi?.amount || 2100)}</Text>
            </View>
          </View>

          <View style={st.monthHeader}>
            <TouchableOpacity onPress={() => setMonthIdx(i => Math.max(0, i - 1))} disabled={monthIdx === 0} style={st.monthArrow}>
              <Text style={[st.monthArrowText, monthIdx === 0 && { opacity: 0.3 }]}>◀</Text>
            </TouchableOpacity>
            <Text style={st.monthTitle}>{MONTHS[cur.m]} {cur.y}</Text>
            <TouchableOpacity onPress={() => setMonthIdx(i => Math.min(months.length - 1, i + 1))} disabled={monthIdx === months.length - 1} style={st.monthArrow}>
              <Text style={[st.monthArrowText, monthIdx === months.length - 1 && { opacity: 0.3 }]}>▶</Text>
            </TouchableOpacity>
          </View>

          <View style={st.weekRow}>
            {WEEKDAYS.map(w => <Text key={w} style={st.weekCell}>{w}</Text>)}
          </View>
          <View style={st.dateGrid}>
            {blanksArr.map((_, i) => <View key={`b${i}`} style={st.dateCell} />)}
            {daysArr.map(d => {
              const date = ymd(cur.y, cur.m, d)
              const free = freeSlots(date)
              const anyFree = free.length > 0
              const bothFree = free.length === 2
              const past = date <= (info.data.from || "")
              return (
                <TouchableOpacity
                  key={date}
                  style={[st.dateCell, anyFree ? (bothFree ? st.dateConfirmed : st.datePending) : (past ? st.datePast : st.dateBlocked)]}
                  disabled={!anyFree}
                  onPress={() => handleDateClick(date)}
                  activeOpacity={0.7}
                >
                  <Text style={[st.dateCellText, anyFree ? (bothFree ? st.dateConfirmedText : st.datePendingText) : (past ? st.datePastText : st.dateBlockedText)]}>{d}</Text>
                  {anyFree && (
                    <View style={{ flexDirection: "row", gap: 2, position: "absolute", bottom: 3 }}>
                      <View style={{ width: 5, height: 5, borderRadius: 3, backgroundColor: "#22c55e" }} />
                      <View style={{ width: 5, height: 5, borderRadius: 3, backgroundColor: bothFree ? "#22c55e" : "#f87171" }} />
                    </View>
                  )}
                </TouchableOpacity>
              )
            })}
          </View>
          <Text style={{ textAlign: "center", fontSize: 12, color: Colors.gray[500], marginTop: 12 }}>
            प्रतिदिन 2 स्लॉट — प्रातः दर्शन और मध्यान्तर श्रृंगार
          </Text>
        </ScrollView>
      </View>
    )
  }

  // ── STEP 2: Slot ──
  if (step === "SELECT_SLOT") {
    const free = freeSlots(selectedDate)
    return (
      <View style={st.root}>
        <WizHeader />
        <ScrollView ref={scrollRef} style={{ flex: 1 }} contentContainerStyle={{ padding: 16 }}>
          <View style={wz.infoCard}>
            <Text style={{ fontSize: 16 }}>📅</Text>
            <Text style={wz.infoText}>{longLabel(selectedDate)}</Text>
          </View>
          <Text style={wz.subtitle}>उपलब्ध स्लॉट:</Text>
          {(["pratah", "madhyantar"] as SlotKey[]).map(slot => {
            const isFree = free.includes(slot)
            const si = SLOT_INFO[slot]
            return (
              <TouchableOpacity key={slot} disabled={!isFree} style={[wz.optionCard, !isFree && { opacity: 0.4 }]} onPress={() => handleSlotSelect(slot)} activeOpacity={0.7}>
                <View style={[wz.optionIcon, { backgroundColor: isFree ? Colors.primary : Colors.gray[200] }]}>
                  <Text style={{ fontSize: 22 }}>{si.icon}</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={wz.optionLabel}>{si.label}</Text>
                  <Text style={wz.optionSub}>{isFree ? `${si.time} — उपलब्ध ✓` : "बुक हो चुका है ✗"}</Text>
                </View>
              </TouchableOpacity>
            )
          })}
          <TouchableOpacity style={wz.backBtnFull} onPress={() => { setSelectedDate(""); goTo("SELECT_DATE") }}>
            <Text style={wz.backBtnFullText}>← कैलेंडर पर वापस</Text>
          </TouchableOpacity>
        </ScrollView>
      </View>
    )
  }

  // ── STEP 3: Type ──
  if (step === "SELECT_TYPE") {
    return (
      <View style={st.root}>
        <WizHeader />
        <ScrollView ref={scrollRef} style={{ flex: 1 }} contentContainerStyle={{ padding: 16 }}>
          <View style={wz.infoCard}>
            <Text style={{ fontSize: 16 }}>📅</Text>
            <Text style={wz.infoText}>{longLabel(selectedDate)}</Text>
            <Text style={{ color: Colors.primary, marginHorizontal: 4 }}>·</Text>
            <Text style={wz.infoText}>{slotLabels[selectedSlot]}</Text>
          </View>
          <Text style={wz.subtitle}>साड़ी का विकल्प चुनें:</Text>
          {Object.entries(shringarTypes).map(([key, typeInfo]) => {
            const isWithSadi = key === "with_sadi"
            return (
              <TouchableOpacity key={key} style={wz.optionCard} onPress={() => { setShringarType(key); goTo("DEVOTEE") }} activeOpacity={0.7}>
                <View style={[wz.optionIcon, { backgroundColor: Colors.primary }]}>
                  <Text style={{ fontSize: 24 }}>{isWithSadi ? "👗" : "🧑"}</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={wz.optionLabel}>{typeInfo.label}</Text>
                  <Text style={wz.optionSub}>{isWithSadi ? "मंदिर की साड़ी से श्रृंगार" : "भक्त अपनी साड़ी लेकर आएंगे"}</Text>
                </View>
                <View style={wz.priceBadge}><Text style={wz.priceBadgeText}>{fmt(typeInfo.amount)}</Text></View>
              </TouchableOpacity>
            )
          })}
          <TouchableOpacity style={wz.backBtnFull} onPress={() => goTo("SELECT_SLOT")}>
            <Text style={wz.backBtnFullText}>← स्लॉट पर वापस</Text>
          </TouchableOpacity>
        </ScrollView>
      </View>
    )
  }

  // ── STEP 4: Devotee Details ──
  if (step === "DEVOTEE") {
    return (
      <KeyboardAvoidingView style={st.root} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <WizHeader />
        <ScrollView ref={scrollRef} style={{ flex: 1 }} contentContainerStyle={{ padding: 16 }} keyboardShouldPersistTaps="handled">
          <Text style={wz.formTitle}>भक्त की जानकारी</Text>
          <View style={wz.badgeRow}>
            <View style={[wz.infoBadge, { backgroundColor: "#FFF7ED", borderColor: "#FDBA74" }]}>
              <Text style={[wz.infoBadgeText, { color: Colors.primary }]}>{longLabel(selectedDate)}</Text>
            </View>
          </View>
          <View style={wz.badgeRow}>
            <View style={[wz.infoBadge, { backgroundColor: "#EFF6FF", borderColor: "#93C5FD" }]}>
              <Text style={[wz.infoBadgeText, { color: "#3b82f6" }]}>{slotLabels[selectedSlot]}</Text>
            </View>
            {shringarType && shringarTypes[shringarType] && (
              <View style={[wz.infoBadge, { backgroundColor: "#F0FDF4", borderColor: "#86EFAC" }]}>
                <Text style={[wz.infoBadgeText, { color: "#16a34a" }]}>{fmt(amount)}</Text>
              </View>
            )}
          </View>

          <Text style={wz.formLabel}>मोबाइल नंबर *</Text>
          <TextInput style={wz.formInput} placeholder="10 अंकों का मोबाइल" placeholderTextColor={Colors.gray[400]} keyboardType="phone-pad" maxLength={10} value={phone} onChangeText={v => setPhone(v.replace(/\D/g, ""))} />

          <Text style={wz.formLabel}>भक्त का नाम *</Text>
          <TextInput style={wz.formInput} placeholder="पूरा नाम" placeholderTextColor={Colors.gray[400]} value={name} onChangeText={setName} />

          <Text style={wz.formLabel}>ईमेल (वैकल्पिक)</Text>
          <TextInput style={wz.formInput} placeholder="ईमेल" placeholderTextColor={Colors.gray[400]} keyboardType="email-address" autoCapitalize="none" value={email} onChangeText={setEmail} />
        </ScrollView>
        <BottomButtons onBack={() => goTo("SELECT_TYPE")} onNext={handleDevoteeSubmit} nextLabel="आगे बढ़ें →" />
      </KeyboardAvoidingView>
    )
  }

  // ── STEP 5: Payment ──
  if (step === "PAYMENT") {
    return (
      <KeyboardAvoidingView style={st.root} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <WizHeader />
        <ScrollView ref={scrollRef} style={{ flex: 1 }} contentContainerStyle={{ padding: 16 }} keyboardShouldPersistTaps="handled">
          <View style={wz.amtCard}>
            <Text style={wz.amtLabel}>कुल राशि</Text>
            <Text style={wz.amtValue}>{fmt(amount)}</Text>
          </View>
          <Text style={wz.payTitle}>भुगतान का तरीका</Text>
          <View style={wz.payGrid}>
            {PAYMENT_METHODS.map(m => (
              <TouchableOpacity
                key={m.key}
                style={[wz.payCard, paymentMethod === m.key && wz.payCardActive]}
                onPress={() => { setPaymentMethod(m.key); setPaymentStatus(m.key === "CASH" ? "PAID" : "PENDING") }}
                activeOpacity={0.7}
              >
                <Text style={{ fontSize: 24, marginBottom: 6 }}>{m.icon}</Text>
                <Text style={[wz.payLabel, paymentMethod === m.key && { color: Colors.primary, fontWeight: "700" }]}>{m.label}</Text>
              </TouchableOpacity>
            ))}
          </View>
          {paymentMethod && paymentMethod !== "CASH" && (
            <View style={{ marginTop: 16 }}>
              <Text style={wz.formLabel}>लेनदेन संदर्भ संख्या</Text>
              <TextInput style={wz.formInput} placeholder="रेफ़रेंस नंबर" placeholderTextColor={Colors.gray[400]} value={transactionRef} onChangeText={setTransactionRef} />
            </View>
          )}
          {paymentMethod && (
            <View style={{ marginTop: 16 }}>
              <Text style={wz.payTitle}>भुगतान की स्थिति</Text>
              <View style={{ flexDirection: "row", gap: 10 }}>
                <TouchableOpacity
                  style={[wz.payStatusBtn, paymentStatus === "PAID" && { borderColor: "#059669", backgroundColor: "#DEF7EC" }]}
                  onPress={() => setPaymentStatus("PAID")}
                >
                  <Text style={{ fontSize: 16 }}>✓</Text>
                  <Text style={[{ fontSize: 13, fontWeight: "600", color: Colors.gray[500] }, paymentStatus === "PAID" && { color: "#059669" }]}>भुगतान सफल</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[wz.payStatusBtn, paymentStatus === "PENDING" && { borderColor: "#D97706", backgroundColor: "#FEF3C7" }]}
                  onPress={() => setPaymentStatus("PENDING")}
                >
                  <Text style={{ fontSize: 16 }}>⏳</Text>
                  <Text style={[{ fontSize: 13, fontWeight: "600", color: Colors.gray[500] }, paymentStatus === "PENDING" && { color: "#D97706" }]}>भुगतान लंबित</Text>
                </TouchableOpacity>
              </View>
            </View>
          )}
        </ScrollView>
        <BottomButtons
          onBack={() => goTo("DEVOTEE")}
          onNext={handlePaymentSubmit}
          nextLabel="बुकिंग की पुष्टि करें"
          disabled={!paymentMethod || createBooking.isPending}
          loading={createBooking.isPending}
        />
      </KeyboardAvoidingView>
    )
  }

  // ── STEP 6: Confirmation ──
  return (
    <View style={st.root}>
      <WizHeader />
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 16, paddingBottom: 30 }}>
        <View style={wz.receiptCard}>
          <View style={{ alignItems: "center", marginBottom: 8 }}>
            <Text style={{ fontSize: 16, fontWeight: "800", color: Colors.black }}>श्री त्रिपुरासुन्दरी मंदिर</Text>
            <Text style={{ fontSize: 11, color: Colors.gray[500], marginTop: 2 }}>व्यवस्थापक मण्डल, बांसवाड़ा (राज.)</Text>
          </View>
          <View style={{ height: 1, backgroundColor: Colors.gray[200], marginVertical: 10 }} />
          <Text style={{ fontSize: 13, color: Colors.gray[600] }}>श्रृंगार बुकिंग रसीद</Text>
          <View style={{ height: 1, backgroundColor: Colors.gray[200], marginVertical: 10 }} />

          <View style={wz.receiptRow}><Text style={wz.receiptLabel}>तिथि</Text><Text style={wz.receiptVal}>{longLabel(selectedDate)}</Text></View>
          <View style={wz.receiptRow}><Text style={wz.receiptLabel}>स्लॉट</Text><Text style={wz.receiptVal}>{slotLabels[selectedSlot]}</Text></View>
          {shringarType && shringarTypes[shringarType] && (
            <View style={wz.receiptRow}><Text style={wz.receiptLabel}>प्रकार</Text><Text style={wz.receiptVal}>{shringarTypes[shringarType].label}</Text></View>
          )}
          <View style={wz.receiptRow}><Text style={wz.receiptLabel}>भक्त</Text><Text style={wz.receiptVal}>{name}</Text></View>
          <View style={wz.receiptRow}><Text style={wz.receiptLabel}>मोबाइल</Text><Text style={wz.receiptVal}>{phone}</Text></View>
          <View style={{ height: 1, backgroundColor: Colors.gray[200], marginVertical: 10 }} />
          <View style={wz.receiptRow}><Text style={{ fontSize: 15, fontWeight: "800", color: Colors.black }}>राशि</Text><Text style={{ fontSize: 17, fontWeight: "800", color: Colors.primary }}>{fmt(amount)}</Text></View>
          <View style={{ height: 1, backgroundColor: Colors.gray[200], marginVertical: 10 }} />
          <View style={wz.receiptRow}><Text style={wz.receiptLabel}>भुगतान</Text><Text style={wz.receiptVal}>{PAY_LABEL[paymentMethod] || paymentMethod}</Text></View>
          <View style={{ flexDirection: "row", alignItems: "center", marginTop: 4 }}>
            <Text style={wz.receiptLabel}>स्थिति: </Text>
            <View style={{ backgroundColor: "#DEF7EC", paddingHorizontal: 10, paddingVertical: 3, borderRadius: 6 }}>
              <Text style={{ fontSize: 12, fontWeight: "700", color: "#059669" }}>सफल</Text>
            </View>
          </View>
          <View style={{ height: 1, backgroundColor: Colors.gray[200], marginVertical: 10 }} />
          <View style={{ alignItems: "center" }}>
            <Text style={{ fontSize: 10, color: Colors.primary }}>यह कंप्यूटर जनित रसीद है</Text>
          </View>
        </View>

        <TouchableOpacity activeOpacity={0.85} onPress={onSuccess}>
          <LinearGradient colors={["#16a34a", "#22c55e"]} style={{ paddingVertical: 14, borderRadius: 12, alignItems: "center", marginTop: 16 }} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }}>
            <Text style={{ fontSize: 14, fontWeight: "700", color: Colors.white }}>✓ पूर्ण — वापस जाएं</Text>
          </LinearGradient>
        </TouchableOpacity>
      </ScrollView>
    </View>
  )
}

// ── Wizard-specific styles ──
const wz = StyleSheet.create({
  bottomBar: { flexDirection: "row", paddingHorizontal: 16, paddingVertical: 12, gap: 10, backgroundColor: Colors.white, borderTopWidth: 1, borderTopColor: Colors.gray[100] },
  backBtn: { paddingVertical: 14, paddingHorizontal: 16, borderRadius: 12, borderWidth: 1.5, borderColor: Colors.gray[200], justifyContent: "center" },
  backBtnText: { fontSize: 14, fontWeight: "600", color: Colors.gray[600] },
  forwardBtn: { paddingVertical: 14, borderRadius: 12, alignItems: "center" },
  forwardBtnText: { fontSize: 14, fontWeight: "700", color: Colors.white },

  titleRow: { flexDirection: "row", alignItems: "center", paddingHorizontal: 16, paddingTop: 16, gap: 10, flexWrap: "wrap" },
  titleText: { fontSize: 18, fontWeight: "800", color: Colors.black },
  priceBadge: { backgroundColor: "#FFF3E0", paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8, borderWidth: 1, borderColor: "#FFE0B2" },
  priceBadgeText: { fontSize: 12, fontWeight: "700", color: Colors.primary },

  infoCard: { flexDirection: "row", alignItems: "center", backgroundColor: "#FFF7ED", borderRadius: 10, paddingHorizontal: 14, paddingVertical: 10, borderWidth: 1, borderColor: "#FFE0B2", gap: 8, flexWrap: "wrap" },
  infoText: { fontSize: 13, fontWeight: "700", color: Colors.primary },

  subtitle: { textAlign: "center", fontSize: 13, fontWeight: "600", color: Colors.gray[600], marginTop: 16, marginBottom: 10 },

  optionCard: { flexDirection: "row", alignItems: "center", borderWidth: 2, borderColor: "#FFE0B2", backgroundColor: "#FFF7ED", borderRadius: 14, padding: 14, marginBottom: 10, gap: 12 },
  optionIcon: { width: 48, height: 48, borderRadius: 24, alignItems: "center", justifyContent: "center" },
  optionLabel: { fontSize: 14, fontWeight: "700", color: Colors.primary },
  optionSub: { fontSize: 11, color: Colors.gray[600], marginTop: 2 },

  backBtnFull: { marginTop: 16, paddingVertical: 14, paddingHorizontal: 16, borderRadius: 12, borderWidth: 1.5, borderColor: Colors.gray[200], alignItems: "center" },
  backBtnFullText: { fontSize: 14, fontWeight: "600", color: Colors.gray[600] },

  formTitle: { fontSize: 18, fontWeight: "800", color: Colors.primary, marginBottom: 8 },
  badgeRow: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginBottom: 6 },
  infoBadge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8, borderWidth: 1 },
  infoBadgeText: { fontSize: 11, fontWeight: "600" },
  formLabel: { fontSize: 13, fontWeight: "600", color: Colors.gray[600], marginBottom: 6, marginTop: 16 },
  formInput: { backgroundColor: "#FAFAFA", borderRadius: 10, paddingHorizontal: 16, paddingVertical: 14, fontSize: 15, color: Colors.black, borderWidth: 1, borderColor: Colors.gray[200] },

  amtCard: { alignItems: "center", backgroundColor: "#FFF7ED", borderRadius: 14, paddingVertical: 18, marginBottom: 20 },
  amtLabel: { fontSize: 13, color: Colors.gray[500] },
  amtValue: { fontSize: 28, fontWeight: "800", color: Colors.primary, marginTop: 4 },
  payTitle: { fontSize: 15, fontWeight: "700", color: Colors.black, marginBottom: 12 },
  payGrid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  payCard: { width: (width - 42 - 10) / 2, alignItems: "center", justifyContent: "center", paddingVertical: 18, borderRadius: 12, borderWidth: 2, borderColor: Colors.gray[200], backgroundColor: Colors.white },
  payCardActive: { borderColor: Colors.primary, backgroundColor: "#FFF7ED" },
  payLabel: { fontSize: 13, fontWeight: "600", color: Colors.gray[500] },
  payStatusBtn: { flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, paddingVertical: 14, borderRadius: 12, borderWidth: 2, borderColor: Colors.gray[200], backgroundColor: Colors.white },

  receiptCard: { backgroundColor: Colors.white, borderRadius: 14, padding: 20, borderWidth: 1, borderColor: Colors.gray[200] },
  receiptRow: { flexDirection: "row", justifyContent: "space-between", paddingVertical: 4 },
  receiptLabel: { fontSize: 13, color: Colors.gray[500] },
  receiptVal: { fontSize: 13, fontWeight: "600", color: Colors.black, flex: 1, textAlign: "right" },
})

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
