import { useState, useCallback, useRef, useMemo } from "react"
import {
  View, Text, StyleSheet, ScrollView, RefreshControl, TouchableOpacity,
  TextInput, ActivityIndicator, Dimensions, KeyboardAvoidingView, Platform, StatusBar,
  type ScrollViewInstance,
} from "react-native"
import { LinearGradient } from "expo-linear-gradient"
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query"
import api from "@/lib/api"
import { Colors } from "@/constants/Colors"
import Toast from "react-native-toast-message"
import { useMode } from "@/lib/mode"
import { router } from "expo-router"

const { width } = Dimensions.get("window")
const CARD_W = (width - 40 - 10) / 2
const fmt = (n: number) => `₹${n.toLocaleString("hi-IN")}`

type SevaService = { name: string; price: string | number; description?: string; category?: string; visibility?: string }
type CartItem = { service: SevaService; quantity: number }
type DevoteeInfo = { name: string; phone: string; email?: string; gotra?: string; address?: string }
type BookingResult = { id: string; orderId: string; bookingNumber?: string; amount: number; status: string; customerName: string; items: Array<{ name: string; price: number; quantity: number }>; paymentMethod?: string; createdAt?: string }
type Step = "SERVICES" | "DEVOTEE" | "PAYMENT" | "DONE"

// ── Special Gradient Card (Shringar, Vastu Daan, Nakad Daan) ──
function SpecialCard({ icon, title, subtitle, price, colors, onPress }: {
  icon: string; title: string; subtitle: string; price?: number
  colors: [string, string]; onPress: () => void
}) {
  return (
    <TouchableOpacity activeOpacity={0.85} onPress={onPress} style={{ width: CARD_W }}>
      <LinearGradient colors={colors} style={s.specialCard} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}>
        <View style={s.specialBubble1} />
        <View style={s.specialBubble2} />
        <View style={{ zIndex: 1 }}>
          <View style={s.specialIconRow}>
            <View style={s.specialIconBox}><Text style={{ fontSize: 14 }}>{icon}</Text></View>
            <Text style={s.specialTitle} numberOfLines={1}>{title}</Text>
          </View>
          <Text style={s.specialSub} numberOfLines={2}>{subtitle}</Text>
        </View>
        {price != null && (
          <View style={s.specialPriceBadge}><Text style={s.specialPriceText}>{fmt(price)}</Text></View>
        )}
      </LinearGradient>
    </TouchableOpacity>
  )
}

// ── Regular Service Card (white) ──
function ServiceCard({ service, onPress }: { service: SevaService; onPress: () => void }) {
  return (
    <TouchableOpacity activeOpacity={0.8} onPress={onPress} style={[s.serviceCard, { width: CARD_W }]}>
      <View style={s.serviceIconRow}>
        <View style={s.serviceIconBox}><Text style={{ fontSize: 12 }}>🙏</Text></View>
        <Text style={s.serviceName} numberOfLines={2}>{service.name}</Text>
      </View>
      {service.description ? <Text style={s.serviceDesc} numberOfLines={2}>{service.description}</Text> : null}
      <View style={s.servicePriceRow}>
        <View style={s.servicePriceBadge}><Text style={s.servicePriceText}>{fmt(Number(service.price))}</Text></View>
      </View>
    </TouchableOpacity>
  )
}

// ── Cart Item Row ──
function CartRow({ item, onUpdate, onRemove }: {
  item: CartItem; onUpdate: (qty: number) => void; onRemove: () => void
}) {
  return (
    <View style={s.cartRow}>
      <View style={{ flex: 1, marginRight: 8 }}>
        <Text style={s.cartItemName} numberOfLines={1}>{item.service.name}</Text>
        <Text style={s.cartItemPrice}>{fmt(Number(item.service.price))} प्रति</Text>
      </View>
      <TouchableOpacity onPress={onRemove} style={{ paddingHorizontal: 6 }}>
        <Text style={{ fontSize: 14, color: Colors.gray[300] }}>✕</Text>
      </TouchableOpacity>
      <View style={s.cartQtyRow}>
        <TouchableOpacity style={s.cartQtyBtn} onPress={() => onUpdate(item.quantity - 1)}>
          <Text style={s.cartQtyBtnText}>−</Text>
        </TouchableOpacity>
        <Text style={s.cartQtyVal}>{item.quantity}</Text>
        <TouchableOpacity style={s.cartQtyBtn} onPress={() => onUpdate(item.quantity + 1)}>
          <Text style={s.cartQtyBtnText}>+</Text>
        </TouchableOpacity>
      </View>
      <Text style={s.cartItemTotal}>{fmt(Number(item.service.price) * item.quantity)}</Text>
    </View>
  )
}

export default function SevaCounterScreen() {
  const queryClient = useQueryClient()
  const { setMode } = useMode()
  const [step, setStep] = useState<Step>("SERVICES")
  const [cart, setCart] = useState<CartItem[]>([])
  const [devotee, setDevotee] = useState<DevoteeInfo>({ name: "", phone: "", email: "", gotra: "", address: "" })
  const [paymentMethod, setPaymentMethod] = useState("")
  const [paymentStatus, setPaymentStatus] = useState("PAID")
  const [transactionRef, setTransactionRef] = useState("")
  const [booking, setBooking] = useState<BookingResult | null>(null)
  const [lookingUp, setLookingUp] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const [search, setSearch] = useState("")
  const scrollRef = useRef<ScrollViewInstance>(null)

  const { data: services, isLoading, refetch } = useQuery({
    queryKey: ["seva-services"],
    queryFn: async () => {
      const res = await api.get("/seva-counter/services")
      return (res.data.data || []) as SevaService[]
    },
  })

  const createBooking = useMutation({
    mutationFn: async (payload: any) => {
      const res = await api.post("/seva-counter/bookings", payload)
      return res.data.data as BookingResult
    },
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["seva-services"] }) },
  })

  const onRefresh = useCallback(async () => { setRefreshing(true); await refetch(); setRefreshing(false) }, [refetch])

  const available = useMemo(() => (services || []).filter(sv => {
    if ((sv.category || "").toLowerCase() === "shringar") return false
    if ((sv.visibility || "both") === "website") return false
    return true
  }), [services])

  const q = search.toLowerCase()
  const shringarMatch = !search || "श्रृंगार बुकिंग".includes(q) || "shringar".includes(q)
  const vastuMatch = !search || "वस्तु दान".includes(q) || "vastu".includes(q)
  const nakadMatch = !search || "नकद दान".includes(q) || "nakad".includes(q) || "cash".includes(q)

  const filtered = useMemo(() => available.filter(sv => {
    if (search) return sv.name.toLowerCase().includes(q)
    return true
  }), [available, search, q])

  const total = cart.reduce((sum, c) => sum + Number(c.service.price) * c.quantity, 0)
  const totalItems = cart.reduce((sum, c) => sum + c.quantity, 0)

  const addToCart = (service: SevaService) => {
    setCart(prev => {
      const idx = prev.findIndex(c => c.service.name === service.name)
      if (idx >= 0) { const n = [...prev]; n[idx] = { ...n[idx], quantity: n[idx].quantity + 1 }; return n }
      return [...prev, { service, quantity: 1 }]
    })
    Toast.show({ type: "success", text1: `${service.name} कार्ट में जोड़ा`, visibilityTime: 1200, topOffset: 60 })
  }

  const updateQty = (idx: number, qty: number) => {
    if (qty < 1) { setCart(prev => prev.filter((_, i) => i !== idx)); return }
    setCart(prev => { const n = [...prev]; n[idx] = { ...n[idx], quantity: qty }; return n })
  }

  const lookupDevotee = async () => {
    if (devotee.phone.length < 10) return
    setLookingUp(true)
    try {
      const res = await api.get("/seva-counter/devotee-lookup", { params: { phone: devotee.phone } })
      if (res.data.data) {
        const d = res.data.data
        setDevotee({ name: d.customerName || "", phone: d.customerPhone || devotee.phone, email: d.customerEmail || "", gotra: d.customerGotra || "", address: d.customerAddress || "" })
        Toast.show({ type: "success", text1: "भक्त मिल गए!", topOffset: 60 })
      }
    } catch {}
    finally { setLookingUp(false) }
  }

  const handleSubmit = async () => {
    if (!paymentMethod) { Toast.show({ type: "error", text1: "भुगतान का तरीका चुनें", topOffset: 60 }); return }
    try {
      const result = await createBooking.mutateAsync({
        customer: { name: devotee.name.trim(), phone: devotee.phone.trim(), email: devotee.email, gotra: devotee.gotra, address: devotee.address },
        items: cart.map(c => ({ name: c.service.name, price: Number(c.service.price), quantity: c.quantity })),
        paymentMethod, paymentStatus, transactionRef: transactionRef || undefined,
      })
      setBooking(result); setStep("DONE")
    } catch (err: any) {
      Toast.show({ type: "error", text1: "बुकिंग विफल", text2: err?.response?.data?.message || err?.message, topOffset: 60 })
    }
  }

  const handleNewBooking = () => {
    setCart([]); setDevotee({ name: "", phone: "", email: "", gotra: "", address: "" })
    setPaymentMethod(""); setPaymentStatus("PAID"); setTransactionRef(""); setBooking(null); setStep("SERVICES")
  }

  const goTo = (st: Step) => { setStep(st); scrollRef.current?.scrollTo({ y: 0, animated: true }) }

  // ════════════════════════════════════════════
  //   STEP 1: SERVICE GRID + INLINE CART
  // ════════════════════════════════════════════
  if (step === "SERVICES") {
    return (
      <View style={s.root}>
        {/* Orange Header */}
        <LinearGradient colors={[Colors.gradient.start, Colors.gradient.end]} style={s.header} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }}>
          <Text style={s.headerTitle}>सेवा काउंटर</Text>
          <TouchableOpacity style={s.switchPill} onPress={() => { setMode("erp"); router.replace("/more" as any) }} activeOpacity={0.8}>
            <Text style={s.switchPillText}>मंदिर ERP →</Text>
          </TouchableOpacity>
        </LinearGradient>

        <ScrollView
          ref={scrollRef}
          style={{ flex: 1 }}
          contentContainerStyle={{ paddingBottom: 30 }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={Colors.primary} />}
        >
          {/* Section Title */}
          <View style={s.sectionHeader}>
            <Text style={{ fontSize: 20 }}>🛒</Text>
            <View>
              <Text style={s.sectionTitle}>सेवा चुनें</Text>
              <Text style={s.sectionSub}>सेवा पर टैप करके कार्ट में जोड़ें</Text>
            </View>
          </View>

          {/* Search */}
          <View style={s.searchWrap}>
            <Text style={{ fontSize: 14, color: Colors.primary }}>🔍</Text>
            <TextInput
              style={s.searchInput}
              placeholder="सेवा खोजें..."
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

          {/* Service Grid */}
          {isLoading ? (
            <View style={s.centerBox}><ActivityIndicator size="large" color={Colors.primary} /></View>
          ) : (
            <View style={s.grid}>
              {/* Special Cards */}
              {shringarMatch && (
                <SpecialCard
                  icon="✨" title="श्रृंगार बुकिंग"
                  subtitle="प्रतिदिन 2 स्लॉट — प्रातः दर्शन और मध्यान्तर"
                  price={2100}
                  colors={["#f97316", "#f59e0b"]}
                  onPress={() => router.push("/shringar")}
                />
              )}
              {vastuMatch && (
                <SpecialCard
                  icon="🎁" title="वस्तु दान"
                  subtitle="वस्तुओं का दान दर्ज करें"
                  colors={["#10b981", "#14b8a6"]}
                  onPress={() => Toast.show({ type: "info", text1: "वस्तु दान जल्द आ रहा है", topOffset: 60 })} // TODO: navigate when vastu-daan screen is built
                />
              )}
              {nakadMatch && (
                <SpecialCard
                  icon="💵" title="नकद दान"
                  subtitle="नकद / UPI / POS दान दर्ज करें"
                  colors={["#3b82f6", "#6366f1"]}
                  onPress={() => router.push("/cash-daan")}
                />
              )}

              {/* Regular Service Cards */}
              {filtered.map((sv, i) => (
                <ServiceCard key={i} service={sv} onPress={() => addToCart(sv)} />
              ))}
            </View>
          )}

          {/* ── Inline Cart ── */}
          {cart.length > 0 && (
            <View style={s.cartSection}>
              <View style={s.cartHeader}>
                <Text style={{ fontSize: 18 }}>🛒</Text>
                <Text style={s.cartTitle}>कार्ट</Text>
                <View style={s.cartBadge}><Text style={s.cartBadgeText}>{totalItems}</Text></View>
                <View style={{ flex: 1 }} />
                <TouchableOpacity onPress={() => setCart([])}>
                  <Text style={s.cartClearText}>🗑️ सभी हटाएं</Text>
                </TouchableOpacity>
              </View>

              {cart.map((item, i) => (
                <CartRow
                  key={i} item={item}
                  onUpdate={(qty) => updateQty(i, qty)}
                  onRemove={() => setCart(prev => prev.filter((_, j) => j !== i))}
                />
              ))}

              <View style={s.cartTotalRow}>
                <Text style={s.cartTotalLabel}>कुल राशि</Text>
                <Text style={s.cartTotalAmt}>{fmt(total)}</Text>
              </View>

              <TouchableOpacity activeOpacity={0.85} onPress={() => goTo("DEVOTEE")}>
                <LinearGradient colors={[Colors.gradient.start, Colors.gradient.end]} style={s.nextBtn} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }}>
                  <Text style={s.nextBtnText}>आगे बढ़ें</Text>
                </LinearGradient>
              </TouchableOpacity>
            </View>
          )}

          {/* Footer */}
          <View style={s.footerInline}>
            <Text style={s.footerText}>Mandir Seva Counter | v1.0.0</Text>
            <Text style={s.footerSub}>Powered by PlaceGo.online</Text>
          </View>
        </ScrollView>
      </View>
    )
  }

  // ════════════════════════════════════════════
  //   STEP 2: DEVOTEE DETAILS
  // ════════════════════════════════════════════
  if (step === "DEVOTEE") {
    return (
      <KeyboardAvoidingView style={s.root} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <LinearGradient colors={[Colors.gradient.start, Colors.gradient.end]} style={s.header} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }}>
          <Text style={{ fontSize: 22 }}>🕉️</Text>
          <Text style={s.headerTitle}>सेवा काउंटर</Text>
          <View style={{ width: 22 }} />
        </LinearGradient>

        <ScrollView ref={scrollRef} style={{ flex: 1 }} contentContainerStyle={{ padding: 16 }} keyboardShouldPersistTaps="handled">
          <View style={s.formCard}>
            <View style={s.phoneInputRow}>
              <TextInput
                style={s.formInput}
                placeholder="10 अंकों का मोबाइल नंबर"
                placeholderTextColor={Colors.gray[400]}
                keyboardType="phone-pad"
                maxLength={10}
                value={devotee.phone}
                onChangeText={v => setDevotee(d => ({ ...d, phone: v }))}
                onEndEditing={lookupDevotee}
              />
              {lookingUp && <ActivityIndicator color={Colors.primary} style={{ position: "absolute", right: 16, top: 18 }} />}
            </View>

            <Text style={s.formLabel}>भक्त का नाम <Text style={{ color: "red" }}>*</Text></Text>
            <TextInput style={s.formInput} placeholder="पूरा नाम" placeholderTextColor={Colors.gray[400]} value={devotee.name} onChangeText={v => setDevotee(d => ({ ...d, name: v }))} />

            <Text style={s.formLabel}>गोत्र</Text>
            <TextInput style={s.formInput} placeholder="गोत्र (वैकल्पिक)" placeholderTextColor={Colors.gray[400]} value={devotee.gotra} onChangeText={v => setDevotee(d => ({ ...d, gotra: v }))} />

            <Text style={s.formLabel}>पता</Text>
            <TextInput style={s.formInput} placeholder="पता (वैकल्पिक)" placeholderTextColor={Colors.gray[400]} value={devotee.address} onChangeText={v => setDevotee(d => ({ ...d, address: v }))} />

            <Text style={s.formLabel}>ईमेल</Text>
            <TextInput style={s.formInput} placeholder="ईमेल (वैकल्पिक)" placeholderTextColor={Colors.gray[400]} keyboardType="email-address" autoCapitalize="none" value={devotee.email} onChangeText={v => setDevotee(d => ({ ...d, email: v }))} />
          </View>
        </ScrollView>

        {/* Bottom Buttons */}
        <View style={s.bottomBar}>
          <TouchableOpacity style={s.backBtn} onPress={() => goTo("SERVICES")}>
            <Text style={s.backBtnText}>← पीछे जाएं</Text>
          </TouchableOpacity>
          <TouchableOpacity activeOpacity={0.85} style={{ flex: 1 }} onPress={() => {
            if (!devotee.name.trim() || !devotee.phone.trim()) { Toast.show({ type: "error", text1: "नाम और फ़ोन आवश्यक है", topOffset: 60 }); return }
            goTo("PAYMENT")
          }}>
            <LinearGradient colors={[Colors.gradient.start, Colors.gradient.end]} style={s.forwardBtn} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }}>
              <Text style={s.forwardBtnText}>आगे बढ़ें →</Text>
            </LinearGradient>
          </TouchableOpacity>
        </View>

        <View style={s.footer}>
          <Text style={s.footerText}>Mandir Seva Counter | v1.0.0</Text>
          <Text style={s.footerSub}>Powered by PlaceGo.online</Text>
        </View>
      </KeyboardAvoidingView>
    )
  }

  // ════════════════════════════════════════════
  //   STEP 3: PAYMENT (6 methods grid)
  // ════════════════════════════════════════════
  if (step === "PAYMENT") {
    const methods = [
      { key: "CASH", label: "नकद", icon: "💵" },
      { key: "UPI", label: "UPI", icon: "📱" },
      { key: "POS_CARD", label: "POS कार्ड", icon: "💳" },
      { key: "CHEQUE", label: "चेक", icon: "📄" },
      { key: "DD", label: "डिमांड ड्राफ्ट", icon: "🏛️" },
      { key: "OTHER", label: "अन्य", icon: "⋯" },
    ]
    return (
      <KeyboardAvoidingView style={s.root} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <LinearGradient colors={[Colors.gradient.start, Colors.gradient.end]} style={s.header} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }}>
          <Text style={{ fontSize: 22 }}>🕉️</Text>
          <Text style={s.headerTitle}>सेवा काउंटर</Text>
          <View style={{ width: 22 }} />
        </LinearGradient>

        <ScrollView ref={scrollRef} style={{ flex: 1 }} contentContainerStyle={{ padding: 16 }} keyboardShouldPersistTaps="handled">
          {/* Total Amount */}
          <View style={s.amtCard}>
            <Text style={s.amtLabel}>कुल राशि</Text>
            <Text style={s.amtValue}>{fmt(total)}</Text>
          </View>

          {/* Payment Methods - 2x3 grid */}
          <Text style={s.payTitle}>भुगतान का तरीका</Text>
          <View style={s.payGrid}>
            {methods.map(m => (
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

          {/* Transaction Ref for non-cash */}
          {paymentMethod && paymentMethod !== "CASH" && (
            <View style={[s.formCard, { marginTop: 16 }]}>
              <Text style={s.formLabel}>लेनदेन संदर्भ संख्या</Text>
              <TextInput style={s.formInput} placeholder="रेफ़रेंस नंबर दें" placeholderTextColor={Colors.gray[400]} value={transactionRef} onChangeText={setTransactionRef} />
            </View>
          )}
        </ScrollView>

        {/* Bottom Buttons */}
        <View style={s.bottomBar}>
          <TouchableOpacity style={s.backBtn} onPress={() => goTo("DEVOTEE")}>
            <Text style={s.backBtnText}>← पीछे जाएं</Text>
          </TouchableOpacity>
          <TouchableOpacity
            activeOpacity={0.85}
            style={[{ flex: 1 }, (!paymentMethod || createBooking.isPending) && { opacity: 0.5 }]}
            onPress={handleSubmit}
            disabled={!paymentMethod || createBooking.isPending}
          >
            <LinearGradient colors={[Colors.gradient.start, Colors.gradient.end]} style={s.forwardBtn} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }}>
              {createBooking.isPending ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text style={s.forwardBtnText}>बुकिंग की पुष्टि करें</Text>
              )}
            </LinearGradient>
          </TouchableOpacity>
        </View>

        <View style={s.footer}>
          <Text style={s.footerText}>Mandir Seva Counter | v1.0.0</Text>
          <Text style={s.footerSub}>Powered by PlaceGo.online</Text>
        </View>
      </KeyboardAvoidingView>
    )
  }

  // ════════════════════════════════════════════
  //   STEP 4: RECEIPT (matches web exactly)
  // ════════════════════════════════════════════
  const receiptDate = booking?.createdAt ? new Date(booking.createdAt).toLocaleString("hi-IN") : new Date().toLocaleString("hi-IN")
  const payMethodLabel: Record<string, string> = { CASH: "नकद", UPI: "UPI", POS_CARD: "POS कार्ड", CHEQUE: "चेक", DD: "डिमांड ड्राफ्ट", OTHER: "अन्य" }

  return (
    <View style={s.root}>
      <LinearGradient colors={[Colors.gradient.start, Colors.gradient.end]} style={s.header} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }}>
        <Text style={{ fontSize: 22 }}>🕉️</Text>
        <Text style={s.headerTitle}>सेवा काउंटर</Text>
        <View style={{ width: 22 }} />
      </LinearGradient>

      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 16, paddingBottom: 30 }}>
        <View style={s.receiptCard}>
          {/* Temple Header */}
          <View style={{ alignItems: "center", marginBottom: 8 }}>
            <Text style={s.receiptTemple}>श्री त्रिपुरासुन्दरी मंदिर</Text>
            <Text style={s.receiptTempleSub}>व्यवस्थापक मण्डल, बांसवाड़ा (राज.)</Text>
          </View>

          <View style={s.receiptDivider} />

          {/* Receipt Info */}
          <Text style={s.receiptInfo}>रसीद संख्या: {booking?.bookingNumber || booking?.orderId}    {receiptDate}</Text>
          <Text style={s.receiptInfo}>भक्त: {booking?.customerName || devotee.name}</Text>
          <Text style={s.receiptInfo}>मोबाइल: {devotee.phone}</Text>

          <View style={s.receiptDivider} />

          {/* Items Table */}
          <View style={s.receiptTableHead}>
            <Text style={[s.receiptTh, { flex: 2 }]}>सेवा</Text>
            <Text style={[s.receiptTh, { flex: 1, textAlign: "center" }]}>मात्रा</Text>
            <Text style={[s.receiptTh, { flex: 1, textAlign: "right" }]}>राशि</Text>
          </View>
          {(booking?.items || cart.map(c => ({ name: c.service.name, price: Number(c.service.price), quantity: c.quantity }))).map((item, i) => (
            <View key={i} style={s.receiptTableRow}>
              <Text style={[s.receiptTd, { flex: 2 }]}>{item.name}</Text>
              <Text style={[s.receiptTd, { flex: 1, textAlign: "center" }]}>{item.quantity}</Text>
              <Text style={[s.receiptTd, { flex: 1, textAlign: "right" }]}>{fmt(item.price * item.quantity)}</Text>
            </View>
          ))}

          <View style={s.receiptDivider} />

          <View style={s.receiptTotalRow}>
            <Text style={s.receiptTotalLabel}>कुल राशि</Text>
            <Text style={s.receiptTotalAmt}>{fmt(booking?.amount || total)}</Text>
          </View>

          <View style={s.receiptDivider} />

          <Text style={s.receiptInfo}>भुगतान: {payMethodLabel[paymentMethod] || paymentMethod}</Text>
          <View style={{ flexDirection: "row", alignItems: "center", marginTop: 4 }}>
            <Text style={s.receiptInfo}>स्थिति: </Text>
            <View style={s.successBadge}><Text style={s.successBadgeText}>सफल</Text></View>
          </View>

          <View style={s.receiptDivider} />

          <View style={{ alignItems: "center", marginTop: 4 }}>
            <Text style={s.receiptFootNote}>काउंटर: {booking?.customerName || devotee.name}</Text>
            <Text style={s.receiptFootNote}>यह कंप्यूटर जनित रसीद है</Text>
            <Text style={s.receiptFootNote}>श्री त्रिपुरा सुंदरी मंदिर ट्रस्ट, बांसवाड़ा</Text>
          </View>
        </View>

        {/* Action Buttons */}
        <TouchableOpacity style={s.printBtn}>
          <Text style={s.printBtnText}>🖨️ रसीद प्रिंट करें</Text>
        </TouchableOpacity>

        <TouchableOpacity activeOpacity={0.85} onPress={handleNewBooking}>
          <LinearGradient colors={["#16a34a", "#22c55e"]} style={s.newBookingBtn} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }}>
            <Text style={s.newBookingBtnText}>+ नई बुकिंग शुरू करें</Text>
          </LinearGradient>
        </TouchableOpacity>
      </ScrollView>

      <View style={s.footer}>
        <Text style={s.footerText}>Mandir Seva Counter | v1.0.0</Text>
        <Text style={s.footerSub}>Powered by PlaceGo.online</Text>
      </View>
    </View>
  )
}

// ════════════════════════════════════════════
//   STYLES
// ════════════════════════════════════════════
const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#FAFAFA" },

  // ── Header ──
  header: {
    flexDirection: "row", alignItems: "center", justifyContent: "space-between",
    paddingHorizontal: 16, paddingTop: (StatusBar.currentHeight || 44) + 6, paddingBottom: 14,
  },
  headerTitle: { fontSize: 17, fontWeight: "800", color: Colors.white, flex: 1 },
  switchPill: { backgroundColor: "rgba(255,255,255,0.3)", paddingHorizontal: 14, paddingVertical: 8, borderRadius: 10, borderWidth: 1, borderColor: "rgba(255,255,255,0.5)" },
  switchPillText: { fontSize: 12, fontWeight: "700", color: Colors.white },

  // ── Section Header ──
  sectionHeader: { flexDirection: "row", alignItems: "center", paddingHorizontal: 16, paddingTop: 16, gap: 10 },
  sectionTitle: { fontSize: 17, fontWeight: "800", color: Colors.black },
  sectionSub: { fontSize: 11, color: Colors.gray[500], marginTop: 1 },

  // ── Search ──
  searchWrap: {
    flexDirection: "row", alignItems: "center", marginHorizontal: 16, marginTop: 12,
    backgroundColor: Colors.white, borderRadius: 12, paddingHorizontal: 14,
    borderWidth: 1, borderColor: Colors.gray[200], height: 46,
  },
  searchInput: { flex: 1, marginLeft: 8, fontSize: 14, color: Colors.black },

  // ── Grid ──
  grid: { flexDirection: "row", flexWrap: "wrap", paddingHorizontal: 16, paddingTop: 14, gap: 10 },
  centerBox: { width: "100%", alignItems: "center", paddingVertical: 60 },

  // ── Special Cards (gradient) ──
  specialCard: { minHeight: 120, padding: 14, borderRadius: 16, justifyContent: "space-between", overflow: "hidden" },
  specialBubble1: { position: "absolute", right: -12, top: -12, width: 60, height: 60, borderRadius: 30, backgroundColor: "rgba(255,255,255,0.1)" },
  specialBubble2: { position: "absolute", right: -4, bottom: 8, width: 30, height: 30, borderRadius: 15, backgroundColor: "rgba(255,255,255,0.1)" },
  specialIconRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  specialIconBox: { width: 30, height: 30, borderRadius: 8, backgroundColor: "rgba(255,255,255,0.2)", alignItems: "center", justifyContent: "center" },
  specialTitle: { fontSize: 14, fontWeight: "800", color: Colors.white, flex: 1 },
  specialSub: { fontSize: 10, color: "rgba(255,255,255,0.8)", marginTop: 6, lineHeight: 14 },
  specialPriceBadge: { alignSelf: "flex-end", backgroundColor: "rgba(255,255,255,0.2)", paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8, marginTop: 8 },
  specialPriceText: { fontSize: 12, fontWeight: "700", color: Colors.white },

  // ── Service Cards (white) ──
  serviceCard: { minHeight: 120, backgroundColor: Colors.white, borderRadius: 16, padding: 14, borderWidth: 1, borderColor: Colors.gray[100], justifyContent: "space-between" },
  serviceIconRow: { flexDirection: "row", alignItems: "flex-start", gap: 8 },
  serviceIconBox: { width: 26, height: 26, borderRadius: 8, backgroundColor: "#FFF3E0", alignItems: "center", justifyContent: "center", marginTop: 2 },
  serviceName: { fontSize: 13, fontWeight: "700", color: Colors.black, flex: 1, lineHeight: 18 },
  serviceDesc: { fontSize: 10, color: Colors.gray[500], marginTop: 4, marginLeft: 34, lineHeight: 14 },
  servicePriceRow: { flexDirection: "row", justifyContent: "flex-end", marginTop: 8 },
  servicePriceBadge: { backgroundColor: "#FFF3E0", paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8, borderWidth: 1, borderColor: "#FFE0B2" },
  servicePriceText: { fontSize: 12, fontWeight: "700", color: Colors.primary },

  // ── Inline Cart ──
  cartSection: { marginHorizontal: 16, marginTop: 20, backgroundColor: Colors.white, borderRadius: 16, padding: 16, borderWidth: 1, borderColor: Colors.gray[100] },
  cartHeader: { flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 12 },
  cartTitle: { fontSize: 16, fontWeight: "800", color: Colors.black },
  cartBadge: { backgroundColor: Colors.primary, width: 22, height: 22, borderRadius: 11, alignItems: "center", justifyContent: "center" },
  cartBadgeText: { fontSize: 11, fontWeight: "800", color: Colors.white },
  cartClearText: { fontSize: 12, fontWeight: "600", color: Colors.gray[400] },

  cartRow: { flexDirection: "row", alignItems: "center", paddingVertical: 12, borderTopWidth: 1, borderTopColor: Colors.gray[100] },
  cartItemName: { fontSize: 14, fontWeight: "600", color: Colors.black },
  cartItemPrice: { fontSize: 11, color: Colors.gray[400], marginTop: 2 },
  cartQtyRow: { flexDirection: "row", alignItems: "center", borderWidth: 1, borderColor: Colors.gray[200], borderRadius: 8, marginLeft: 8 },
  cartQtyBtn: { width: 32, height: 32, alignItems: "center", justifyContent: "center" },
  cartQtyBtnText: { fontSize: 16, fontWeight: "600", color: Colors.black },
  cartQtyVal: { fontSize: 14, fontWeight: "700", color: Colors.black, minWidth: 24, textAlign: "center", borderLeftWidth: 1, borderRightWidth: 1, borderColor: Colors.gray[200], paddingVertical: 6 },
  cartItemTotal: { fontSize: 14, fontWeight: "700", color: Colors.primary, minWidth: 55, textAlign: "right", marginLeft: 8 },

  cartTotalRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingTop: 12, borderTopWidth: 1, borderTopColor: Colors.gray[200], marginTop: 4 },
  cartTotalLabel: { fontSize: 15, fontWeight: "700", color: Colors.black },
  cartTotalAmt: { fontSize: 18, fontWeight: "800", color: Colors.primary },

  nextBtn: { paddingVertical: 14, borderRadius: 12, alignItems: "center", marginTop: 14 },
  nextBtnText: { fontSize: 15, fontWeight: "700", color: Colors.white },

  // ── Footer ──
  footer: { alignItems: "center", paddingVertical: 10, borderTopWidth: 1, borderTopColor: Colors.gray[100], backgroundColor: Colors.white },
  footerInline: { alignItems: "center", paddingVertical: 16, marginTop: 10 },
  footerText: { fontSize: 12, fontWeight: "600", color: Colors.gray[500] },
  footerSub: { fontSize: 10, color: Colors.gray[300], marginTop: 2 },

  // ── Form ──
  formCard: { backgroundColor: Colors.white, borderRadius: 16, padding: 16 },
  formLabel: { fontSize: 13, fontWeight: "600", color: Colors.gray[600], marginBottom: 6, marginTop: 16 },
  formInput: { backgroundColor: "#FAFAFA", borderRadius: 10, paddingHorizontal: 16, paddingVertical: 14, fontSize: 15, color: Colors.black, borderWidth: 1, borderColor: Colors.gray[200] },
  phoneInputRow: { position: "relative" },

  // ── Bottom Bar ──
  bottomBar: { flexDirection: "row", paddingHorizontal: 16, paddingVertical: 12, gap: 10, backgroundColor: Colors.white, borderTopWidth: 1, borderTopColor: Colors.gray[100] },
  backBtn: { paddingVertical: 14, paddingHorizontal: 16, borderRadius: 12, borderWidth: 1.5, borderColor: Colors.gray[200], justifyContent: "center" },
  backBtnText: { fontSize: 14, fontWeight: "600", color: Colors.gray[600] },
  forwardBtn: { paddingVertical: 14, borderRadius: 12, alignItems: "center" },
  forwardBtnText: { fontSize: 14, fontWeight: "700", color: Colors.white },

  // ── Payment ──
  amtCard: { alignItems: "center", backgroundColor: "#FFF7ED", borderRadius: 14, paddingVertical: 18, marginBottom: 20 },
  amtLabel: { fontSize: 13, color: Colors.gray[500] },
  amtValue: { fontSize: 28, fontWeight: "800", color: Colors.primary, marginTop: 4 },
  payTitle: { fontSize: 15, fontWeight: "700", color: Colors.black, marginBottom: 12 },
  payGrid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  payCard: {
    width: (width - 42 - 10) / 2, alignItems: "center", justifyContent: "center",
    paddingVertical: 18, borderRadius: 12, borderWidth: 2, borderColor: Colors.gray[200], backgroundColor: Colors.white,
  },
  payCardActive: { borderColor: Colors.primary, backgroundColor: "#FFF7ED" },
  payIcon: { fontSize: 24, marginBottom: 6 },
  payLabel: { fontSize: 13, fontWeight: "600", color: Colors.gray[500] },
  payLabelActive: { color: Colors.primary, fontWeight: "700" },

  // ── Receipt ──
  receiptCard: { backgroundColor: Colors.white, borderRadius: 14, padding: 20, borderWidth: 1, borderColor: Colors.gray[200] },
  receiptTemple: { fontSize: 16, fontWeight: "800", color: Colors.black },
  receiptTempleSub: { fontSize: 11, color: Colors.gray[500], marginTop: 2 },
  receiptDivider: { height: 1, backgroundColor: Colors.gray[200], marginVertical: 10 },
  receiptInfo: { fontSize: 13, color: Colors.gray[600], lineHeight: 20 },
  receiptTableHead: { flexDirection: "row", paddingVertical: 6 },
  receiptTh: { fontSize: 12, fontWeight: "700", color: Colors.gray[500] },
  receiptTableRow: { flexDirection: "row", paddingVertical: 5 },
  receiptTd: { fontSize: 13, color: Colors.black },
  receiptTotalRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  receiptTotalLabel: { fontSize: 14, fontWeight: "700", color: Colors.black },
  receiptTotalAmt: { fontSize: 16, fontWeight: "800", color: Colors.primary },
  successBadge: { backgroundColor: "#DEF7EC", paddingHorizontal: 10, paddingVertical: 3, borderRadius: 6 },
  successBadgeText: { fontSize: 12, fontWeight: "700", color: "#059669" },
  receiptFootNote: { fontSize: 10, color: Colors.primary, textAlign: "center", lineHeight: 16 },

  printBtn: { borderWidth: 1.5, borderColor: Colors.gray[200], borderRadius: 12, paddingVertical: 14, alignItems: "center", marginTop: 16, backgroundColor: Colors.white },
  printBtnText: { fontSize: 14, fontWeight: "600", color: Colors.black },
  newBookingBtn: { paddingVertical: 14, borderRadius: 12, alignItems: "center", marginTop: 10 },
  newBookingBtnText: { fontSize: 14, fontWeight: "700", color: Colors.white },
})
