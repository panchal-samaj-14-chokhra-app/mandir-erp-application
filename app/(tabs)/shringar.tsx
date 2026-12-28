import { useState, useMemo, useCallback, useRef } from "react"
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity, TextInput,
  ActivityIndicator, Dimensions, KeyboardAvoidingView, Platform,
} from "react-native"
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

const pad = (n: number) => String(n).padStart(2, "0")
const ymd = (y: number, m: number, d: number) => `${y}-${pad(m + 1)}-${pad(d)}`
const parts = (s: string) => s.split("-").map(Number) as [number, number, number]
function longLabel(s: string) {
  const [y, m, d] = parts(s)
  const wd = new Date(Date.UTC(y, m - 1, d)).getUTCDay()
  return `${d} ${MONTHS[m - 1]} ${y} (${WEEKDAYS_LONG[wd]})`
}

type SlotKey = "pratah" | "madhyantar"
type ShringarTypeInfo = { label: string; amount: number }
type ShringarInfo = {
  data: { from: string; to: string; booked: Record<string, string[]> }
  slots: SlotKey[]
  slotLabels: Record<string, string>
  amount: number
  shringarTypes: Record<string, ShringarTypeInfo>
}
type ShringarBookingResult = {
  id: string; date: string; slot: string | null; name: string; phone: string | null
  email: string | null; status: string; amount: number | null
  paymentStatus: string | null; paymentMethod: string | null
  createdAt: string; staffName?: string | null
}

type Step = "SELECT_DATE" | "SELECT_SLOT" | "SELECT_TYPE" | "DEVOTEE" | "PAYMENT" | "CONFIRMATION"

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

const PAY_LABEL: Record<string, string> = { CASH: "नकद", UPI: "UPI", POS_CARD: "POS कार्ड", CHEQUE: "चेक", DD: "डिमांड ड्राफ्ट", OTHER: "अन्य" }

export default function ShringarScreen() {
  const queryClient = useQueryClient()
  const scrollRef = useRef<ScrollView>(null)

  const [step, setStep] = useState<Step>("SELECT_DATE")
  const [monthIdx, setMonthIdx] = useState(0)
  const [selectedDate, setSelectedDate] = useState("")
  const [selectedSlot, setSelectedSlot] = useState("")
  const [shringarType, setShringarType] = useState("")
  const [name, setName] = useState("")
  const [phone, setPhone] = useState("")
  const [email, setEmail] = useState("")
  const [paymentMethod, setPaymentMethod] = useState("")
  const [paymentStatus, setPaymentStatus] = useState("")
  const [transactionRef, setTransactionRef] = useState("")
  const [confirmedBooking, setConfirmedBooking] = useState<ShringarBookingResult | null>(null)

  const { data: info, isLoading, isError, refetch } = useQuery({
    queryKey: ["shringar-availability"],
    queryFn: async () => {
      const res = await api.get("/shringar/counter/availability")
      return res.data as ShringarInfo
    },
  })

  const createBooking = useMutation({
    mutationFn: async (payload: any) => {
      const res = await api.post("/shringar/counter/book", payload)
      return res.data as ShringarBookingResult
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["shringar-availability"] })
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

  const goTo = (s: Step) => { setStep(s); scrollRef.current?.scrollTo({ y: 0, animated: true }) }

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
      const booking = await createBooking.mutateAsync({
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
      setConfirmedBooking(booking)
      goTo("CONFIRMATION")
      Toast.show({ type: "success", text1: "श्रृंगार बुकिंग सफल!", topOffset: 60 })
    } catch (err: any) {
      Toast.show({ type: "error", text1: "बुकिंग विफल", text2: err?.response?.data?.message || err?.message, topOffset: 60 })
    }
  }

  const handleNewBooking = () => {
    setStep("SELECT_DATE"); setSelectedDate(""); setSelectedSlot(""); setShringarType("")
    setName(""); setPhone(""); setEmail(""); setPaymentMethod(""); setPaymentStatus("")
    setTransactionRef(""); setConfirmedBooking(null)
  }

  // ── Header ──
  const Header = () => (
    <LinearGradient colors={[Colors.gradient.start, Colors.gradient.end]} style={s.header} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }}>
      <Text style={{ fontSize: 22 }}>🕉️</Text>
      <Text style={s.headerTitle}>सेवा काउंटर</Text>
      <View style={{ width: 22 }} />
    </LinearGradient>
  )

  const Footer = () => (
    <View style={s.footer}>
      <Text style={s.footerText}>Mandir Seva Counter | v1.0.0</Text>
      <Text style={s.footerSub}>Powered by PlaceGo.online</Text>
    </View>
  )

  const BottomButtons = ({ onBack, onNext, nextLabel, disabled, loading }: {
    onBack: () => void; onNext: () => void; nextLabel: string; disabled?: boolean; loading?: boolean
  }) => (
    <View style={s.bottomBar}>
      <TouchableOpacity style={s.backBtn} onPress={onBack}>
        <Text style={s.backBtnText}>← पीछे जाएं</Text>
      </TouchableOpacity>
      <TouchableOpacity
        activeOpacity={0.85} style={[{ flex: 1 }, disabled && { opacity: 0.5 }]}
        onPress={onNext} disabled={disabled}
      >
        <LinearGradient colors={[Colors.gradient.start, Colors.gradient.end]} style={s.forwardBtn} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }}>
          {loading ? <ActivityIndicator color="#fff" /> : <Text style={s.forwardBtnText}>{nextLabel}</Text>}
        </LinearGradient>
      </TouchableOpacity>
    </View>
  )

  // ── Loading / Error ──
  if (isLoading) {
    return (
      <View style={s.root}>
        <Header />
        <View style={s.centerBox}><ActivityIndicator size="large" color={Colors.primary} /><Text style={s.loadingText}>श्रृंगार कैलेंडर लोड हो रहा है…</Text></View>
        <Footer />
      </View>
    )
  }
  if (isError || !info?.data) {
    return (
      <View style={s.root}>
        <Header />
        <View style={s.centerBox}>
          <Text style={s.errorText}>डेटा लोड करने में त्रुटि हुई</Text>
          <TouchableOpacity style={s.retryBtn} onPress={() => refetch()}>
            <Text style={s.retryBtnText}>पुनः प्रयास करें</Text>
          </TouchableOpacity>
        </View>
        <Footer />
      </View>
    )
  }

  // ════════════════════════════════════════════
  //   STEP 1: CALENDAR DATE PICKER
  // ════════════════════════════════════════════
  if (step === "SELECT_DATE") {
    if (months.length === 0) {
      return (
        <View style={s.root}>
          <Header />
          <View style={s.centerBox}><Text style={s.emptyText}>कोई उपलब्ध तिथि नहीं मिली</Text></View>
          <Footer />
        </View>
      )
    }

    const cur = months[monthIdx]
    const firstWd = new Date(Date.UTC(cur.y, cur.m, 1)).getUTCDay()
    const daysInMonth = new Date(Date.UTC(cur.y, cur.m + 1, 0)).getUTCDate()
    const blanks = Array.from({ length: firstWd }, () => null)
    const days = Array.from({ length: daysInMonth }, (_, i) => i + 1)

    return (
      <View style={s.root}>
        <Header />
        <ScrollView ref={scrollRef} style={{ flex: 1 }} contentContainerStyle={{ paddingBottom: 20 }}>
          {/* Title */}
          <View style={s.calTitle}>
            <Text style={{ fontSize: 20 }}>📅</Text>
            <Text style={s.calTitleText}>श्रृंगार बुकिंग</Text>
            <View style={s.priceBadge}>
              <Text style={s.priceBadgeText}>{fmt(shringarTypes.without_sadi?.amount || 1100)} — {fmt(shringarTypes.with_sadi?.amount || 2100)}</Text>
            </View>
          </View>

          {/* Month Header */}
          <View style={s.calMonthHeader}>
            <TouchableOpacity onPress={() => setMonthIdx(i => Math.max(0, i - 1))} disabled={monthIdx === 0} style={s.calArrow}>
              <Text style={[s.calArrowText, monthIdx === 0 && { opacity: 0.3 }]}>◀</Text>
            </TouchableOpacity>
            <Text style={s.calMonthText}>{MONTHS[cur.m]} {cur.y}</Text>
            <TouchableOpacity onPress={() => setMonthIdx(i => Math.min(months.length - 1, i + 1))} disabled={monthIdx === months.length - 1} style={s.calArrow}>
              <Text style={[s.calArrowText, monthIdx === months.length - 1 && { opacity: 0.3 }]}>▶</Text>
            </TouchableOpacity>
          </View>

          {/* Month Tabs */}
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.monthTabs}>
            {months.map((mo, i) => (
              <TouchableOpacity key={`${mo.y}-${mo.m}`} style={[s.monthTab, i === monthIdx && s.monthTabActive]} onPress={() => setMonthIdx(i)}>
                <Text style={[s.monthTabText, i === monthIdx && s.monthTabTextActive]}>{MONTHS[mo.m]}</Text>
              </TouchableOpacity>
            ))}
          </ScrollView>

          {/* Weekday Headers */}
          <View style={s.weekRow}>
            {WEEKDAYS.map(w => <Text key={w} style={s.weekCell}>{w}</Text>)}
          </View>

          {/* Date Grid */}
          <View style={s.dateGrid}>
            {blanks.map((_, i) => <View key={`b${i}`} style={s.dateCell} />)}
            {days.map(d => {
              const date = ymd(cur.y, cur.m, d)
              const free = freeSlots(date)
              const anyFree = free.length > 0
              const bothFree = free.length === 2
              const past = date <= (info.data.from || "")

              return (
                <TouchableOpacity
                  key={date}
                  style={[
                    s.dateCell,
                    anyFree ? (bothFree ? s.dateBothFree : s.dateOneFree) : (past ? s.datePast : s.dateBooked),
                  ]}
                  disabled={!anyFree}
                  onPress={() => handleDateClick(date)}
                  activeOpacity={0.7}
                >
                  <Text style={[
                    s.dateCellText,
                    anyFree ? (bothFree ? s.dateBothFreeText : s.dateOneFreeText) : (past ? s.datePastText : s.dateBookedText),
                  ]}>{d}</Text>
                  {anyFree && (
                    <View style={s.dotRow}>
                      <View style={[s.dot, { backgroundColor: "#22c55e" }]} />
                      <View style={[s.dot, { backgroundColor: bothFree ? "#22c55e" : "#f87171" }]} />
                    </View>
                  )}
                </TouchableOpacity>
              )
            })}
          </View>

          {/* Legend */}
          <View style={s.legend}>
            <View style={s.legendItem}><View style={[s.legendBox, { borderColor: "#86efac", backgroundColor: "#f0fdf4" }]} /><Text style={s.legendText}>दोनों स्लॉट</Text></View>
            <View style={s.legendItem}><View style={[s.legendBox, { borderColor: "#fcd34d", backgroundColor: "#fffbeb" }]} /><Text style={s.legendText}>1 स्लॉट</Text></View>
            <View style={s.legendItem}><View style={[s.legendBox, { borderColor: "#fecaca", backgroundColor: "#fef2f2" }]} /><Text style={s.legendText}>बुक</Text></View>
          </View>

          <Text style={s.infoText}>प्रतिदिन 2 स्लॉट — प्रातः दर्शन और मध्यान्तर श्रृंगार</Text>
        </ScrollView>
        <Footer />
      </View>
    )
  }

  // ════════════════════════════════════════════
  //   STEP 2: SLOT PICKER
  // ════════════════════════════════════════════
  if (step === "SELECT_SLOT") {
    const free = freeSlots(selectedDate)
    return (
      <View style={s.root}>
        <Header />
        <ScrollView ref={scrollRef} style={{ flex: 1 }} contentContainerStyle={{ padding: 16 }}>
          <View style={s.card}>
            <LinearGradient colors={[Colors.gradient.start, Colors.gradient.end]} style={s.cardHeader} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }}>
              <Text style={s.cardHeaderText}>स्लॉट चुनें</Text>
            </LinearGradient>
            <View style={{ padding: 16 }}>
              {/* Selected date */}
              <View style={s.dateDisplay}>
                <Text style={{ fontSize: 16 }}>📅</Text>
                <Text style={s.dateDisplayText}>{longLabel(selectedDate)}</Text>
              </View>

              <Text style={s.slotSubtitle}>उपलब्ध स्लॉट:</Text>

              {(["pratah", "madhyantar"] as SlotKey[]).map(slot => {
                const isFree = free.includes(slot)
                const si = SLOT_INFO[slot]
                return (
                  <TouchableOpacity
                    key={slot} disabled={!isFree}
                    style={[s.slotCard, !isFree && s.slotCardDisabled]}
                    onPress={() => handleSlotSelect(slot)}
                    activeOpacity={0.7}
                  >
                    <View style={[s.slotIconCircle, isFree ? s.slotIconFree : s.slotIconBooked]}>
                      <Text style={{ fontSize: 22 }}>{si.icon}</Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={[s.slotLabel, !isFree && { color: Colors.gray[400] }]}>{si.label}</Text>
                      <Text style={[s.slotSub, !isFree && { color: Colors.gray[300] }]}>
                        {isFree ? `${si.time} — उपलब्ध ✓` : "बुक हो चुका है ✗"}
                      </Text>
                    </View>
                    {isFree && (
                      <View style={s.slotPriceBadge}>
                        <Text style={s.slotPriceText}>{fmt(shringarTypes.without_sadi?.amount || 1100)}+</Text>
                      </View>
                    )}
                  </TouchableOpacity>
                )
              })}

              <TouchableOpacity style={[s.backBtn, { marginTop: 16, alignSelf: "stretch" }]} onPress={() => { setSelectedDate(""); goTo("SELECT_DATE") }}>
                <Text style={[s.backBtnText, { textAlign: "center" }]}>← कैलेंडर पर वापस जाएं</Text>
              </TouchableOpacity>
            </View>
          </View>
        </ScrollView>
        <Footer />
      </View>
    )
  }

  // ════════════════════════════════════════════
  //   STEP 3: SHRINGAR TYPE SELECTION
  // ════════════════════════════════════════════
  if (step === "SELECT_TYPE") {
    return (
      <View style={s.root}>
        <Header />
        <ScrollView ref={scrollRef} style={{ flex: 1 }} contentContainerStyle={{ padding: 16 }}>
          <View style={s.card}>
            <LinearGradient colors={[Colors.gradient.start, Colors.gradient.end]} style={s.cardHeader} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }}>
              <Text style={s.cardHeaderText}>श्रृंगार प्रकार चुनें</Text>
            </LinearGradient>
            <View style={{ padding: 16 }}>
              <View style={s.dateDisplay}>
                <Text style={{ fontSize: 16 }}>📅</Text>
                <Text style={s.dateDisplayText}>{longLabel(selectedDate)}</Text>
                <Text style={{ color: Colors.primary, marginHorizontal: 6 }}>·</Text>
                <Text style={s.dateDisplaySlot}>{slotLabels[selectedSlot]}</Text>
              </View>

              <Text style={s.slotSubtitle}>साड़ी का विकल्प चुनें:</Text>

              {Object.entries(shringarTypes).map(([key, typeInfo]) => {
                const isWithSadi = key === "with_sadi"
                return (
                  <TouchableOpacity
                    key={key}
                    style={s.typeCard}
                    onPress={() => { setShringarType(key); goTo("DEVOTEE") }}
                    activeOpacity={0.7}
                  >
                    <View style={s.typeIconCircle}>
                      <Text style={{ fontSize: 24 }}>{isWithSadi ? "👗" : "🧑"}</Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={s.typeLabel}>{typeInfo.label}</Text>
                      <Text style={s.typeSub}>
                        {isWithSadi ? "मंदिर की साड़ी से श्रृंगार" : "भक्त अपनी साड़ी लेकर आएंगे"}
                      </Text>
                    </View>
                    <View style={s.typePriceBadge}>
                      <Text style={s.typePriceText}>{fmt(typeInfo.amount)}</Text>
                    </View>
                  </TouchableOpacity>
                )
              })}

              <TouchableOpacity style={[s.backBtn, { marginTop: 16, alignSelf: "stretch" }]} onPress={() => goTo("SELECT_SLOT")}>
                <Text style={[s.backBtnText, { textAlign: "center" }]}>← स्लॉट पर वापस जाएं</Text>
              </TouchableOpacity>
            </View>
          </View>
        </ScrollView>
        <Footer />
      </View>
    )
  }

  // ════════════════════════════════════════════
  //   STEP 4: DEVOTEE DETAILS
  // ════════════════════════════════════════════
  if (step === "DEVOTEE") {
    return (
      <KeyboardAvoidingView style={s.root} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <Header />
        <ScrollView ref={scrollRef} style={{ flex: 1 }} contentContainerStyle={{ padding: 16 }} keyboardShouldPersistTaps="handled">
          <View style={s.card}>
            <View style={{ padding: 16 }}>
              <Text style={s.formTitle}>भक्त की जानकारी</Text>

              {/* Info badges */}
              <View style={s.badgeRow}>
                <View style={[s.infoBadge, { backgroundColor: "#FFF7ED", borderColor: "#FDBA74" }]}>
                  <Text style={[s.infoBadgeText, { color: Colors.primary }]}>{longLabel(selectedDate)}</Text>
                </View>
                <View style={[s.infoBadge, { backgroundColor: "#EFF6FF", borderColor: "#93C5FD" }]}>
                  <Text style={[s.infoBadgeText, { color: "#3b82f6" }]}>{slotLabels[selectedSlot]}</Text>
                </View>
              </View>
              <View style={s.badgeRow}>
                {shringarType && shringarTypes[shringarType] && (
                  <View style={[s.infoBadge, { backgroundColor: "#FAF5FF", borderColor: "#C4B5FD" }]}>
                    <Text style={[s.infoBadgeText, { color: "#7c3aed" }]}>{shringarTypes[shringarType].label}</Text>
                  </View>
                )}
                <View style={[s.infoBadge, { backgroundColor: "#F0FDF4", borderColor: "#86EFAC" }]}>
                  <Text style={[s.infoBadgeText, { color: "#16a34a" }]}>{fmt(amount)}</Text>
                </View>
              </View>

              <Text style={s.formLabel}>मोबाइल नंबर <Text style={{ color: "red" }}>*</Text></Text>
              <TextInput
                style={s.formInput}
                placeholder="10 अंकों का मोबाइल नंबर"
                placeholderTextColor={Colors.gray[400]}
                keyboardType="phone-pad"
                maxLength={10}
                value={phone}
                onChangeText={v => setPhone(v.replace(/\D/g, ""))}
              />

              <Text style={s.formLabel}>भक्त का नाम <Text style={{ color: "red" }}>*</Text></Text>
              <TextInput
                style={s.formInput}
                placeholder="पूरा नाम"
                placeholderTextColor={Colors.gray[400]}
                value={name}
                onChangeText={setName}
              />

              <Text style={s.formLabel}>ईमेल</Text>
              <TextInput
                style={s.formInput}
                placeholder="ईमेल (वैकल्पिक)"
                placeholderTextColor={Colors.gray[400]}
                keyboardType="email-address"
                autoCapitalize="none"
                value={email}
                onChangeText={setEmail}
              />
            </View>
          </View>
        </ScrollView>
        <BottomButtons onBack={() => goTo("SELECT_TYPE")} onNext={handleDevoteeSubmit} nextLabel="आगे बढ़ें →" />
        <Footer />
      </KeyboardAvoidingView>
    )
  }

  // ════════════════════════════════════════════
  //   STEP 5: PAYMENT
  // ════════════════════════════════════════════
  if (step === "PAYMENT") {
    return (
      <KeyboardAvoidingView style={s.root} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <Header />
        <ScrollView ref={scrollRef} style={{ flex: 1 }} contentContainerStyle={{ padding: 16 }} keyboardShouldPersistTaps="handled">
          {/* Total */}
          <View style={s.amtCard}>
            <Text style={s.amtLabel}>कुल राशि</Text>
            <Text style={s.amtValue}>{fmt(amount)}</Text>
          </View>

          <Text style={s.payTitle}>भुगतान का तरीका</Text>
          <View style={s.payGrid}>
            {PAYMENT_METHODS.map(m => (
              <TouchableOpacity
                key={m.key}
                style={[s.payCard, paymentMethod === m.key && s.payCardActive]}
                onPress={() => { setPaymentMethod(m.key); setPaymentStatus(m.key === "CASH" ? "PAID" : "PENDING") }}
                activeOpacity={0.7}
              >
                <Text style={s.payIcon}>{m.icon}</Text>
                <Text style={[s.payLabel, paymentMethod === m.key && s.payLabelActive]}>{m.label}</Text>
              </TouchableOpacity>
            ))}
          </View>

          {paymentMethod && paymentMethod !== "CASH" && (
            <View style={[s.card, { padding: 16, marginTop: 16 }]}>
              <Text style={s.formLabel}>लेनदेन संदर्भ संख्या</Text>
              <TextInput style={s.formInput} placeholder="रेफ़रेंस नंबर दें" placeholderTextColor={Colors.gray[400]} value={transactionRef} onChangeText={setTransactionRef} />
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
        <Footer />
      </KeyboardAvoidingView>
    )
  }

  // ════════════════════════════════════════════
  //   STEP 6: CONFIRMATION / RECEIPT
  // ════════════════════════════════════════════
  const receiptDate = confirmedBooking?.createdAt ? new Date(confirmedBooking.createdAt).toLocaleString("hi-IN") : new Date().toLocaleString("hi-IN")

  return (
    <View style={s.root}>
      <Header />
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 16, paddingBottom: 30 }}>
        <View style={s.receiptCard}>
          <View style={{ alignItems: "center", marginBottom: 8 }}>
            <Text style={s.receiptTemple}>श्री त्रिपुरासुन्दरी मंदिर</Text>
            <Text style={s.receiptTempleSub}>व्यवस्थापक मण्डल, बांसवाड़ा (राज.)</Text>
          </View>

          <View style={s.divider} />

          <Text style={s.receiptInfo}>श्रृंगार बुकिंग रसीद</Text>
          <Text style={s.receiptInfo}>दिनांक: {receiptDate}</Text>

          <View style={s.divider} />

          <View style={s.receiptRow}><Text style={s.receiptLabel}>तिथि</Text><Text style={s.receiptVal}>{longLabel(selectedDate)}</Text></View>
          <View style={s.receiptRow}><Text style={s.receiptLabel}>स्लॉट</Text><Text style={s.receiptVal}>{slotLabels[selectedSlot] || selectedSlot}</Text></View>
          {shringarType && shringarTypes[shringarType] && (
            <View style={s.receiptRow}><Text style={s.receiptLabel}>प्रकार</Text><Text style={s.receiptVal}>{shringarTypes[shringarType].label}</Text></View>
          )}
          <View style={s.receiptRow}><Text style={s.receiptLabel}>भक्त</Text><Text style={s.receiptVal}>{confirmedBooking?.name || name}</Text></View>
          <View style={s.receiptRow}><Text style={s.receiptLabel}>मोबाइल</Text><Text style={s.receiptVal}>{confirmedBooking?.phone || phone}</Text></View>

          <View style={s.divider} />

          <View style={s.receiptRow}><Text style={s.receiptTotalLabel}>राशि</Text><Text style={s.receiptTotalVal}>{fmt(confirmedBooking?.amount || amount)}</Text></View>

          <View style={s.divider} />

          <View style={s.receiptRow}><Text style={s.receiptLabel}>भुगतान</Text><Text style={s.receiptVal}>{PAY_LABEL[paymentMethod] || paymentMethod}</Text></View>
          <View style={{ flexDirection: "row", alignItems: "center", marginTop: 4 }}>
            <Text style={s.receiptLabel}>स्थिति: </Text>
            <View style={s.successBadge}><Text style={s.successBadgeText}>सफल</Text></View>
          </View>

          <View style={s.divider} />

          <View style={{ alignItems: "center", marginTop: 4 }}>
            <Text style={s.receiptFootNote}>यह कंप्यूटर जनित रसीद है</Text>
            <Text style={s.receiptFootNote}>श्री त्रिपुरा सुंदरी मंदिर ट्रस्ट, बांसवाड़ा</Text>
          </View>
        </View>

        <TouchableOpacity style={s.printBtn}>
          <Text style={s.printBtnText}>🖨️ रसीद प्रिंट करें</Text>
        </TouchableOpacity>

        <TouchableOpacity activeOpacity={0.85} onPress={handleNewBooking}>
          <LinearGradient colors={["#16a34a", "#22c55e"]} style={s.newBookingBtn} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }}>
            <Text style={s.newBookingBtnText}>+ नई बुकिंग शुरू करें</Text>
          </LinearGradient>
        </TouchableOpacity>
      </ScrollView>
      <Footer />
    </View>
  )
}

// ════════════════════════════════════════════
//   STYLES
// ════════════════════════════════════════════
const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#FAFAFA" },

  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 16, paddingTop: 10, paddingBottom: 14 },
  headerTitle: { fontSize: 17, fontWeight: "800", color: Colors.white },

  footer: { alignItems: "center", paddingVertical: 10, borderTopWidth: 1, borderTopColor: Colors.gray[100], backgroundColor: Colors.white },
  footerText: { fontSize: 12, fontWeight: "600", color: Colors.gray[500] },
  footerSub: { fontSize: 10, color: Colors.gray[300], marginTop: 2 },

  centerBox: { flex: 1, alignItems: "center", justifyContent: "center" },
  loadingText: { fontSize: 14, color: Colors.gray[500], marginTop: 12 },
  errorText: { fontSize: 15, fontWeight: "600", color: Colors.danger, marginBottom: 12 },
  retryBtn: { paddingHorizontal: 20, paddingVertical: 10, borderRadius: 10, backgroundColor: Colors.primary },
  retryBtnText: { fontSize: 14, fontWeight: "600", color: Colors.white },
  emptyText: { fontSize: 15, color: Colors.gray[400] },

  // Calendar
  calTitle: { flexDirection: "row", alignItems: "center", paddingHorizontal: 16, paddingTop: 16, gap: 10, flexWrap: "wrap" },
  calTitleText: { fontSize: 18, fontWeight: "800", color: Colors.black },
  priceBadge: { backgroundColor: "#FFF3E0", paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8, borderWidth: 1, borderColor: "#FFE0B2" },
  priceBadgeText: { fontSize: 12, fontWeight: "700", color: Colors.primary },

  calMonthHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginHorizontal: 16, marginTop: 12, backgroundColor: Colors.primary, borderRadius: 12, paddingVertical: 10, paddingHorizontal: 16 },
  calArrow: { padding: 4 },
  calArrowText: { fontSize: 16, color: Colors.white },
  calMonthText: { fontSize: 18, fontWeight: "800", color: Colors.white },

  monthTabs: { paddingHorizontal: 16, paddingVertical: 10, gap: 8 },
  monthTab: { paddingHorizontal: 14, paddingVertical: 6, borderRadius: 16, backgroundColor: Colors.white, borderWidth: 1, borderColor: "#FFE0B2" },
  monthTabActive: { backgroundColor: Colors.primary, borderColor: Colors.primary },
  monthTabText: { fontSize: 12, fontWeight: "600", color: Colors.primary },
  monthTabTextActive: { color: Colors.white },

  weekRow: { flexDirection: "row", paddingHorizontal: 16, marginTop: 4 },
  weekCell: { width: CELL_SIZE, textAlign: "center", fontSize: 12, fontWeight: "700", color: Colors.primary, paddingVertical: 6 },

  dateGrid: { flexDirection: "row", flexWrap: "wrap", paddingHorizontal: 16 },
  dateCell: { width: CELL_SIZE, height: CELL_SIZE, alignItems: "center", justifyContent: "center", borderRadius: 10, marginVertical: 2 },
  dateBothFree: { backgroundColor: "#f0fdf4", borderWidth: 2, borderColor: "#86efac" },
  dateOneFree: { backgroundColor: "#fffbeb", borderWidth: 2, borderColor: "#fcd34d" },
  dateBooked: { backgroundColor: "#fef2f2", borderWidth: 1, borderColor: "#fecaca" },
  datePast: {},
  dateCellText: { fontSize: 14, fontWeight: "600" },
  dateBothFreeText: { color: "#166534" },
  dateOneFreeText: { color: "#92400e" },
  dateBookedText: { color: "#fca5a5", textDecorationLine: "line-through" },
  datePastText: { color: Colors.gray[300] },
  dotRow: { flexDirection: "row", gap: 2, position: "absolute", bottom: 3 },
  dot: { width: 5, height: 5, borderRadius: 3 },

  legend: { flexDirection: "row", justifyContent: "center", gap: 16, marginTop: 16, flexWrap: "wrap" },
  legendItem: { flexDirection: "row", alignItems: "center", gap: 6 },
  legendBox: { width: 16, height: 16, borderRadius: 4, borderWidth: 2 },
  legendText: { fontSize: 11, color: Colors.gray[600] },

  infoText: { textAlign: "center", fontSize: 12, color: Colors.gray[500], marginTop: 12, paddingHorizontal: 16 },

  // Card
  card: { backgroundColor: Colors.white, borderRadius: 16, borderWidth: 1, borderColor: "#FFE0B2", overflow: "hidden" },
  cardHeader: { paddingVertical: 14, paddingHorizontal: 16, borderTopLeftRadius: 16, borderTopRightRadius: 16 },
  cardHeaderText: { fontSize: 16, fontWeight: "800", color: Colors.white },

  // Date display
  dateDisplay: { flexDirection: "row", alignItems: "center", backgroundColor: "#FFF7ED", borderRadius: 10, paddingHorizontal: 14, paddingVertical: 10, borderWidth: 1, borderColor: "#FFE0B2", gap: 8, flexWrap: "wrap" },
  dateDisplayText: { fontSize: 13, fontWeight: "700", color: Colors.primary },
  dateDisplaySlot: { fontSize: 13, fontWeight: "600", color: Colors.primary },

  // Slot cards
  slotSubtitle: { textAlign: "center", fontSize: 13, fontWeight: "600", color: Colors.gray[600], marginTop: 16, marginBottom: 10 },
  slotCard: { flexDirection: "row", alignItems: "center", borderWidth: 2, borderColor: "#FFE0B2", backgroundColor: "#FFF7ED", borderRadius: 14, padding: 14, marginBottom: 10, gap: 12 },
  slotCardDisabled: { borderColor: Colors.gray[200], backgroundColor: Colors.gray[50], opacity: 0.5 },
  slotIconCircle: { width: 48, height: 48, borderRadius: 24, alignItems: "center", justifyContent: "center" },
  slotIconFree: { backgroundColor: Colors.primary },
  slotIconBooked: { backgroundColor: Colors.gray[200] },
  slotLabel: { fontSize: 14, fontWeight: "700", color: Colors.primary },
  slotSub: { fontSize: 11, color: Colors.gray[600], marginTop: 2 },
  slotPriceBadge: { backgroundColor: "#F0FDF4", paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8, borderWidth: 1, borderColor: "#86EFAC" },
  slotPriceText: { fontSize: 12, fontWeight: "700", color: "#16a34a" },

  // Type cards
  typeCard: { flexDirection: "row", alignItems: "center", borderWidth: 2, borderColor: "#FFE0B2", backgroundColor: "#FFF7ED", borderRadius: 14, padding: 14, marginBottom: 10, gap: 12 },
  typeIconCircle: { width: 54, height: 54, borderRadius: 27, backgroundColor: Colors.primary, alignItems: "center", justifyContent: "center" },
  typeLabel: { fontSize: 14, fontWeight: "700", color: Colors.primary },
  typeSub: { fontSize: 11, color: Colors.gray[600], marginTop: 2 },
  typePriceBadge: { backgroundColor: "#F0FDF4", paddingHorizontal: 12, paddingVertical: 6, borderRadius: 8, borderWidth: 1, borderColor: "#86EFAC" },
  typePriceText: { fontSize: 14, fontWeight: "700", color: "#16a34a" },

  // Form
  formTitle: { fontSize: 18, fontWeight: "800", color: Colors.primary, marginBottom: 8 },
  badgeRow: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginBottom: 6 },
  infoBadge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8, borderWidth: 1 },
  infoBadgeText: { fontSize: 11, fontWeight: "600" },
  formLabel: { fontSize: 13, fontWeight: "600", color: Colors.gray[600], marginBottom: 6, marginTop: 16 },
  formInput: { backgroundColor: "#FAFAFA", borderRadius: 10, paddingHorizontal: 16, paddingVertical: 14, fontSize: 15, color: Colors.black, borderWidth: 1, borderColor: Colors.gray[200] },

  // Bottom bar
  bottomBar: { flexDirection: "row", paddingHorizontal: 16, paddingVertical: 12, gap: 10, backgroundColor: Colors.white, borderTopWidth: 1, borderTopColor: Colors.gray[100] },
  backBtn: { paddingVertical: 14, paddingHorizontal: 16, borderRadius: 12, borderWidth: 1.5, borderColor: Colors.gray[200], justifyContent: "center" },
  backBtnText: { fontSize: 14, fontWeight: "600", color: Colors.gray[600] },
  forwardBtn: { paddingVertical: 14, borderRadius: 12, alignItems: "center" },
  forwardBtnText: { fontSize: 14, fontWeight: "700", color: Colors.white },

  // Payment
  amtCard: { alignItems: "center", backgroundColor: "#FFF7ED", borderRadius: 14, paddingVertical: 18, marginBottom: 20 },
  amtLabel: { fontSize: 13, color: Colors.gray[500] },
  amtValue: { fontSize: 28, fontWeight: "800", color: Colors.primary, marginTop: 4 },
  payTitle: { fontSize: 15, fontWeight: "700", color: Colors.black, marginBottom: 12 },
  payGrid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  payCard: { width: (width - 42 - 10) / 2, alignItems: "center", justifyContent: "center", paddingVertical: 18, borderRadius: 12, borderWidth: 2, borderColor: Colors.gray[200], backgroundColor: Colors.white },
  payCardActive: { borderColor: Colors.primary, backgroundColor: "#FFF7ED" },
  payIcon: { fontSize: 24, marginBottom: 6 },
  payLabel: { fontSize: 13, fontWeight: "600", color: Colors.gray[500] },
  payLabelActive: { color: Colors.primary, fontWeight: "700" },

  // Receipt
  receiptCard: { backgroundColor: Colors.white, borderRadius: 14, padding: 20, borderWidth: 1, borderColor: Colors.gray[200] },
  receiptTemple: { fontSize: 16, fontWeight: "800", color: Colors.black },
  receiptTempleSub: { fontSize: 11, color: Colors.gray[500], marginTop: 2 },
  divider: { height: 1, backgroundColor: Colors.gray[200], marginVertical: 10 },
  receiptInfo: { fontSize: 13, color: Colors.gray[600], lineHeight: 20 },
  receiptRow: { flexDirection: "row", justifyContent: "space-between", paddingVertical: 4 },
  receiptLabel: { fontSize: 13, color: Colors.gray[500] },
  receiptVal: { fontSize: 13, fontWeight: "600", color: Colors.black, flex: 1, textAlign: "right" },
  receiptTotalLabel: { fontSize: 15, fontWeight: "800", color: Colors.black },
  receiptTotalVal: { fontSize: 17, fontWeight: "800", color: Colors.primary },
  successBadge: { backgroundColor: "#DEF7EC", paddingHorizontal: 10, paddingVertical: 3, borderRadius: 6 },
  successBadgeText: { fontSize: 12, fontWeight: "700", color: "#059669" },
  receiptFootNote: { fontSize: 10, color: Colors.primary, textAlign: "center", lineHeight: 16 },

  printBtn: { borderWidth: 1.5, borderColor: Colors.gray[200], borderRadius: 12, paddingVertical: 14, alignItems: "center", marginTop: 16, backgroundColor: Colors.white },
  printBtnText: { fontSize: 14, fontWeight: "600", color: Colors.black },
  newBookingBtn: { paddingVertical: 14, borderRadius: 12, alignItems: "center", marginTop: 10 },
  newBookingBtnText: { fontSize: 14, fontWeight: "700", color: Colors.white },
})
