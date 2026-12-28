import { useState, useCallback, useRef } from "react"
import {
  View, Text, StyleSheet, ScrollView, RefreshControl, TouchableOpacity,
  TextInput, ActivityIndicator, Alert, Dimensions, KeyboardAvoidingView, Platform,
} from "react-native"
import { LinearGradient } from "expo-linear-gradient"
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query"
import api from "@/lib/api"
import { Colors } from "@/constants/Colors"
import Toast from "react-native-toast-message"

const { width } = Dimensions.get("window")
const fmt = (n: number) => `₹${n.toLocaleString("hi-IN")}`

type SevaService = { name: string; price: string | number; description?: string; category?: string; visibility?: string }
type CartItem = { service: SevaService; quantity: number }
type DevoteeInfo = { name: string; phone: string; email?: string; gotra?: string }
type BookingResult = { id: string; orderId: string; bookingNumber?: string; amount: number; status: string; customerName: string; items: Array<{ name: string; price: number; quantity: number }> }

type Step = "SERVICES" | "CART" | "DEVOTEE" | "PAYMENT" | "DONE"

function ServiceCard({ service, onAdd }: { service: SevaService; onAdd: () => void }) {
  return (
    <TouchableOpacity style={styles.serviceCard} onPress={onAdd} activeOpacity={0.7}>
      <View style={styles.serviceCardInner}>
        <Text style={styles.serviceName} numberOfLines={2}>{service.name}</Text>
        {service.description ? <Text style={styles.serviceDesc} numberOfLines={1}>{service.description}</Text> : null}
        <View style={styles.servicePriceRow}>
          <Text style={styles.servicePrice}>{fmt(Number(service.price))}</Text>
          <View style={styles.addBadge}>
            <Text style={styles.addBadgeText}>+ जोड़ें</Text>
          </View>
        </View>
      </View>
    </TouchableOpacity>
  )
}

function CartItemRow({ item, onPlus, onMinus, onRemove }: { item: CartItem; onPlus: () => void; onMinus: () => void; onRemove: () => void }) {
  return (
    <View style={styles.cartRow}>
      <View style={{ flex: 1 }}>
        <Text style={styles.cartItemName}>{item.service.name}</Text>
        <Text style={styles.cartItemPrice}>{fmt(Number(item.service.price))} × {item.quantity}</Text>
      </View>
      <View style={styles.qtyRow}>
        <TouchableOpacity style={styles.qtyBtn} onPress={item.quantity > 1 ? onMinus : onRemove}>
          <Text style={styles.qtyBtnText}>{item.quantity > 1 ? "−" : "✕"}</Text>
        </TouchableOpacity>
        <Text style={styles.qtyText}>{item.quantity}</Text>
        <TouchableOpacity style={styles.qtyBtn} onPress={onPlus}>
          <Text style={styles.qtyBtnText}>+</Text>
        </TouchableOpacity>
      </View>
      <Text style={styles.cartItemTotal}>{fmt(Number(item.service.price) * item.quantity)}</Text>
    </View>
  )
}

export default function SevaCounterScreen() {
  const queryClient = useQueryClient()
  const [step, setStep] = useState<Step>("SERVICES")
  const [cart, setCart] = useState<CartItem[]>([])
  const [devotee, setDevotee] = useState<DevoteeInfo>({ name: "", phone: "", email: "", gotra: "" })
  const [paymentMethod, setPaymentMethod] = useState("CASH")
  const [transactionRef, setTransactionRef] = useState("")
  const [booking, setBooking] = useState<BookingResult | null>(null)
  const [lookingUp, setLookingUp] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const [search, setSearch] = useState("")
  const scrollRef = useRef<any>(null)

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

  const onRefresh = useCallback(async () => {
    setRefreshing(true)
    await refetch()
    setRefreshing(false)
  }, [refetch])

  const filtered = (services || []).filter(s => {
    if ((s.category || "").toLowerCase() === "shringar") return false
    if ((s.visibility || "both") === "website") return false
    if (search) return s.name.toLowerCase().includes(search.toLowerCase())
    return true
  })

  const total = cart.reduce((s, c) => s + Number(c.service.price) * c.quantity, 0)

  const addToCart = (service: SevaService) => {
    setCart(prev => {
      const idx = prev.findIndex(c => c.service.name === service.name)
      if (idx >= 0) {
        const next = [...prev]
        next[idx] = { ...next[idx], quantity: next[idx].quantity + 1 }
        return next
      }
      return [...prev, { service, quantity: 1 }]
    })
    Toast.show({ type: "success", text1: `${service.name} जोड़ा गया`, visibilityTime: 1200, topOffset: 60 })
  }

  const lookupDevotee = async () => {
    if (devotee.phone.length < 10) return
    setLookingUp(true)
    try {
      const res = await api.get("/seva-counter/devotee-lookup", { params: { phone: devotee.phone } })
      if (res.data.data) {
        const d = res.data.data
        setDevotee({ name: d.customerName || "", phone: d.customerPhone || devotee.phone, email: d.customerEmail || "", gotra: d.customerGotra || "" })
        Toast.show({ type: "success", text1: "भक्त मिल गए!", topOffset: 60 })
      }
    } catch { /* not found */ }
    finally { setLookingUp(false) }
  }

  const handleSubmit = async () => {
    if (!devotee.name.trim() || !devotee.phone.trim()) {
      Toast.show({ type: "error", text1: "नाम और फ़ोन आवश्यक है", topOffset: 60 })
      return
    }
    try {
      const result = await createBooking.mutateAsync({
        customer: { name: devotee.name.trim(), phone: devotee.phone.trim(), email: devotee.email, gotra: devotee.gotra },
        items: cart.map(c => ({ name: c.service.name, price: Number(c.service.price), quantity: c.quantity })),
        paymentMethod,
        paymentStatus: "PAID",
        transactionRef: transactionRef || undefined,
      })
      setBooking(result)
      setStep("DONE")
    } catch (err: any) {
      Toast.show({ type: "error", text1: "बुकिंग विफल", text2: err?.response?.data?.message || err?.message, topOffset: 60 })
    }
  }

  const handleNewBooking = () => {
    setCart([])
    setDevotee({ name: "", phone: "", email: "", gotra: "" })
    setPaymentMethod("CASH")
    setTransactionRef("")
    setBooking(null)
    setStep("SERVICES")
  }

  const goToStep = (s: Step) => {
    setStep(s)
    scrollRef.current?.scrollTo({ y: 0, animated: true })
  }

  // ── SERVICES STEP ──
  if (step === "SERVICES") {
    return (
      <View style={styles.container}>
        <LinearGradient colors={[Colors.gradient.start, Colors.gradient.end]} style={styles.header}>
          <Text style={styles.headerTitle}>सेवा काउंटर</Text>
          <Text style={styles.headerSub}>सेवा चुनें और बुकिंग करें</Text>
        </LinearGradient>

        <View style={styles.searchRow}>
          <TextInput
            style={styles.searchInput}
            placeholder="सेवा खोजें..."
            placeholderTextColor={Colors.gray[400]}
            value={search}
            onChangeText={setSearch}
          />
        </View>

        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={styles.serviceGrid}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={Colors.primary} />}
        >
          {isLoading ? (
            <View style={styles.loadingBox}><ActivityIndicator size="large" color={Colors.primary} /></View>
          ) : filtered.length === 0 ? (
            <View style={styles.emptyBox}><Text style={styles.emptyText}>कोई सेवा नहीं मिली</Text></View>
          ) : (
            filtered.map((s, i) => <ServiceCard key={i} service={s} onAdd={() => addToCart(s)} />)
          )}
          <View style={{ height: cart.length > 0 ? 100 : 20 }} />
        </ScrollView>

        {cart.length > 0 && (
          <TouchableOpacity style={styles.cartFab} onPress={() => goToStep("CART")} activeOpacity={0.85}>
            <LinearGradient colors={[Colors.gradient.start, Colors.gradient.end]} style={styles.cartFabGradient}>
              <View style={styles.cartBadge}><Text style={styles.cartBadgeText}>{cart.reduce((s, c) => s + c.quantity, 0)}</Text></View>
              <Text style={styles.cartFabText}>कार्ट देखें</Text>
              <Text style={styles.cartFabTotal}>{fmt(total)}</Text>
            </LinearGradient>
          </TouchableOpacity>
        )}
      </View>
    )
  }

  // ── CART STEP ──
  if (step === "CART") {
    return (
      <View style={styles.container}>
        <LinearGradient colors={[Colors.gradient.start, Colors.gradient.end]} style={styles.header}>
          <TouchableOpacity onPress={() => goToStep("SERVICES")}><Text style={styles.backBtn}>← वापस</Text></TouchableOpacity>
          <Text style={styles.headerTitle}>आपकी कार्ट</Text>
        </LinearGradient>

        <ScrollView ref={scrollRef} style={{ flex: 1 }} contentContainerStyle={{ padding: 16 }}>
          {cart.map((item, i) => (
            <CartItemRow
              key={i}
              item={item}
              onPlus={() => setCart(prev => { const n = [...prev]; n[i] = { ...n[i], quantity: n[i].quantity + 1 }; return n })}
              onMinus={() => setCart(prev => { const n = [...prev]; n[i] = { ...n[i], quantity: n[i].quantity - 1 }; return n })}
              onRemove={() => setCart(prev => prev.filter((_, j) => j !== i))}
            />
          ))}

          <View style={styles.totalCard}>
            <Text style={styles.totalLabel}>कुल राशि</Text>
            <Text style={styles.totalValue}>{fmt(total)}</Text>
          </View>
        </ScrollView>

        <View style={styles.bottomBar}>
          <TouchableOpacity style={styles.clearBtn} onPress={() => { setCart([]); goToStep("SERVICES") }}>
            <Text style={styles.clearBtnText}>खाली करें</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.nextBtn} onPress={() => goToStep("DEVOTEE")} activeOpacity={0.85}>
            <LinearGradient colors={[Colors.gradient.start, Colors.gradient.end]} style={styles.nextBtnGradient}>
              <Text style={styles.nextBtnText}>आगे बढ़ें →</Text>
            </LinearGradient>
          </TouchableOpacity>
        </View>
      </View>
    )
  }

  // ── DEVOTEE STEP ──
  if (step === "DEVOTEE") {
    return (
      <KeyboardAvoidingView style={styles.container} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <LinearGradient colors={[Colors.gradient.start, Colors.gradient.end]} style={styles.header}>
          <TouchableOpacity onPress={() => goToStep("CART")}><Text style={styles.backBtn}>← वापस</Text></TouchableOpacity>
          <Text style={styles.headerTitle}>भक्त विवरण</Text>
        </LinearGradient>

        <ScrollView ref={scrollRef} style={{ flex: 1 }} contentContainerStyle={{ padding: 16 }} keyboardShouldPersistTaps="handled">
          <View style={styles.formCard}>
            <Text style={styles.formLabel}>फ़ोन नंबर *</Text>
            <View style={styles.phoneRow}>
              <TextInput
                style={[styles.formInput, { flex: 1 }]}
                placeholder="10 अंक का नंबर"
                placeholderTextColor={Colors.gray[400]}
                keyboardType="phone-pad"
                maxLength={10}
                value={devotee.phone}
                onChangeText={v => setDevotee(d => ({ ...d, phone: v }))}
                onEndEditing={lookupDevotee}
              />
              {lookingUp && <ActivityIndicator color={Colors.primary} style={{ marginLeft: 8 }} />}
            </View>

            <Text style={styles.formLabel}>नाम *</Text>
            <TextInput
              style={styles.formInput}
              placeholder="भक्त का नाम"
              placeholderTextColor={Colors.gray[400]}
              value={devotee.name}
              onChangeText={v => setDevotee(d => ({ ...d, name: v }))}
            />

            <Text style={styles.formLabel}>ईमेल</Text>
            <TextInput
              style={styles.formInput}
              placeholder="email@example.com"
              placeholderTextColor={Colors.gray[400]}
              keyboardType="email-address"
              autoCapitalize="none"
              value={devotee.email}
              onChangeText={v => setDevotee(d => ({ ...d, email: v }))}
            />

            <Text style={styles.formLabel}>गोत्र</Text>
            <TextInput
              style={styles.formInput}
              placeholder="गोत्र"
              placeholderTextColor={Colors.gray[400]}
              value={devotee.gotra}
              onChangeText={v => setDevotee(d => ({ ...d, gotra: v }))}
            />
          </View>
        </ScrollView>

        <View style={styles.bottomBar}>
          <TouchableOpacity style={styles.nextBtn} onPress={() => {
            if (!devotee.name.trim() || !devotee.phone.trim()) {
              Toast.show({ type: "error", text1: "नाम और फ़ोन आवश्यक है", topOffset: 60 })
              return
            }
            goToStep("PAYMENT")
          }} activeOpacity={0.85}>
            <LinearGradient colors={[Colors.gradient.start, Colors.gradient.end]} style={styles.nextBtnGradient}>
              <Text style={styles.nextBtnText}>भुगतान करें → {fmt(total)}</Text>
            </LinearGradient>
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    )
  }

  // ── PAYMENT STEP ──
  if (step === "PAYMENT") {
    const methods = [
      { key: "CASH", label: "नकद", icon: "💵" },
      { key: "UPI", label: "UPI", icon: "📱" },
      { key: "CARD", label: "कार्ड", icon: "💳" },
    ]
    return (
      <KeyboardAvoidingView style={styles.container} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <LinearGradient colors={[Colors.gradient.start, Colors.gradient.end]} style={styles.header}>
          <TouchableOpacity onPress={() => goToStep("DEVOTEE")}><Text style={styles.backBtn}>← वापस</Text></TouchableOpacity>
          <Text style={styles.headerTitle}>भुगतान</Text>
        </LinearGradient>

        <ScrollView ref={scrollRef} style={{ flex: 1 }} contentContainerStyle={{ padding: 16 }} keyboardShouldPersistTaps="handled">
          <View style={styles.totalCard}>
            <Text style={styles.totalLabel}>कुल भुगतान</Text>
            <Text style={[styles.totalValue, { fontSize: 32 }]}>{fmt(total)}</Text>
            <Text style={styles.totalSub}>{devotee.name} · {cart.reduce((s, c) => s + c.quantity, 0)} सेवाएं</Text>
          </View>

          <Text style={[styles.formLabel, { marginTop: 20, marginBottom: 12 }]}>भुगतान का तरीका</Text>
          <View style={styles.payMethodRow}>
            {methods.map(m => (
              <TouchableOpacity
                key={m.key}
                style={[styles.payMethodCard, paymentMethod === m.key && styles.payMethodActive]}
                onPress={() => setPaymentMethod(m.key)}
                activeOpacity={0.7}
              >
                <Text style={styles.payMethodIcon}>{m.icon}</Text>
                <Text style={[styles.payMethodLabel, paymentMethod === m.key && styles.payMethodLabelActive]}>{m.label}</Text>
              </TouchableOpacity>
            ))}
          </View>

          {paymentMethod !== "CASH" && (
            <>
              <Text style={[styles.formLabel, { marginTop: 16 }]}>ट्रांज़ैक्शन रेफ़रेंस</Text>
              <TextInput
                style={styles.formInput}
                placeholder="रेफ़रेंस नंबर"
                placeholderTextColor={Colors.gray[400]}
                value={transactionRef}
                onChangeText={setTransactionRef}
              />
            </>
          )}
        </ScrollView>

        <View style={styles.bottomBar}>
          <TouchableOpacity
            style={[styles.nextBtn, createBooking.isPending && { opacity: 0.6 }]}
            onPress={handleSubmit}
            disabled={createBooking.isPending}
            activeOpacity={0.85}
          >
            <LinearGradient colors={[Colors.success, "#059669"]} style={styles.nextBtnGradient}>
              {createBooking.isPending ? (
                <ActivityIndicator color={Colors.white} />
              ) : (
                <Text style={styles.nextBtnText}>✓ बुकिंग पूर्ण करें</Text>
              )}
            </LinearGradient>
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    )
  }

  // ── DONE STEP ──
  return (
    <View style={styles.container}>
      <LinearGradient colors={[Colors.success, "#059669"]} style={[styles.header, { paddingVertical: 32 }]}>
        <Text style={{ fontSize: 48, textAlign: "center" }}>✅</Text>
        <Text style={[styles.headerTitle, { textAlign: "center", marginTop: 8 }]}>बुकिंग सफल!</Text>
      </LinearGradient>

      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 16 }}>
        <View style={styles.formCard}>
          <View style={styles.confirmRow}><Text style={styles.confirmLabel}>बुकिंग नं.</Text><Text style={styles.confirmValue}>{booking?.bookingNumber || booking?.orderId || "-"}</Text></View>
          <View style={styles.confirmRow}><Text style={styles.confirmLabel}>भक्त</Text><Text style={styles.confirmValue}>{booking?.customerName}</Text></View>
          <View style={styles.confirmRow}><Text style={styles.confirmLabel}>राशि</Text><Text style={[styles.confirmValue, { color: Colors.success, fontWeight: "800" }]}>{fmt(booking?.amount || 0)}</Text></View>
          <View style={styles.confirmRow}><Text style={styles.confirmLabel}>स्थिति</Text><Text style={[styles.confirmValue, { color: Colors.success }]}>भुगतान प्राप्त</Text></View>
          {booking?.items?.map((item, i) => (
            <View key={i} style={[styles.confirmRow, { borderTopWidth: i === 0 ? 1 : 0, borderTopColor: Colors.gray[100], paddingTop: i === 0 ? 12 : 0 }]}>
              <Text style={styles.confirmLabel}>{item.name}</Text>
              <Text style={styles.confirmValue}>×{item.quantity} = {fmt(item.price * item.quantity)}</Text>
            </View>
          ))}
        </View>
      </ScrollView>

      <View style={styles.bottomBar}>
        <TouchableOpacity style={styles.nextBtn} onPress={handleNewBooking} activeOpacity={0.85}>
          <LinearGradient colors={[Colors.gradient.start, Colors.gradient.end]} style={styles.nextBtnGradient}>
            <Text style={styles.nextBtnText}>+ नई बुकिंग</Text>
          </LinearGradient>
        </TouchableOpacity>
      </View>
    </View>
  )
}

const serviceCardWidth = (width - 48 - 12) / 2

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  header: { paddingHorizontal: 20, paddingTop: 14, paddingBottom: 20, borderBottomLeftRadius: 28, borderBottomRightRadius: 28 },
  headerTitle: { fontSize: 22, fontWeight: "800", color: Colors.white },
  headerSub: { fontSize: 13, color: "rgba(255,255,255,0.75)", marginTop: 4 },
  backBtn: { color: "rgba(255,255,255,0.9)", fontSize: 15, fontWeight: "600", marginBottom: 6 },

  searchRow: { paddingHorizontal: 16, paddingTop: 16 },
  searchInput: {
    backgroundColor: Colors.white, borderRadius: 16, paddingHorizontal: 16, paddingVertical: 14,
    fontSize: 15, color: Colors.black, borderWidth: 1, borderColor: Colors.gray[200],
    shadowColor: Colors.shadow.card, shadowOffset: { width: 0, height: 2 }, shadowOpacity: 1, shadowRadius: 6, elevation: 2,
  },

  serviceGrid: { flexDirection: "row", flexWrap: "wrap", padding: 16, gap: 12 },
  serviceCard: { width: serviceCardWidth },
  serviceCardInner: {
    backgroundColor: Colors.white, borderRadius: 20, padding: 16,
    shadowColor: Colors.shadow.card, shadowOffset: { width: 0, height: 4 }, shadowOpacity: 1, shadowRadius: 12, elevation: 3,
    borderWidth: 1, borderColor: Colors.gray[100],
  },
  serviceName: { fontSize: 14, fontWeight: "700", color: Colors.black, marginBottom: 4 },
  serviceDesc: { fontSize: 11, color: Colors.gray[400], marginBottom: 8 },
  servicePriceRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginTop: 4 },
  servicePrice: { fontSize: 16, fontWeight: "800", color: Colors.primary },
  addBadge: { backgroundColor: Colors.card.orange, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 10 },
  addBadgeText: { fontSize: 11, fontWeight: "700", color: Colors.primary },

  loadingBox: { flex: 1, width: "100%", justifyContent: "center", alignItems: "center", paddingVertical: 60 },
  emptyBox: { width: "100%", alignItems: "center", paddingVertical: 60 },
  emptyText: { fontSize: 15, color: Colors.gray[400] },

  cartFab: { position: "absolute", bottom: 16, left: 16, right: 16 },
  cartFabGradient: { flexDirection: "row", alignItems: "center", paddingVertical: 16, paddingHorizontal: 20, borderRadius: 20, shadowColor: Colors.shadow.primary, shadowOffset: { width: 0, height: 6 }, shadowOpacity: 1, shadowRadius: 16, elevation: 8 },
  cartBadge: { backgroundColor: Colors.white, width: 28, height: 28, borderRadius: 14, alignItems: "center", justifyContent: "center", marginRight: 12 },
  cartBadgeText: { fontSize: 14, fontWeight: "800", color: Colors.primary },
  cartFabText: { fontSize: 16, fontWeight: "700", color: Colors.white, flex: 1 },
  cartFabTotal: { fontSize: 16, fontWeight: "800", color: Colors.white },

  cartRow: {
    flexDirection: "row", alignItems: "center", backgroundColor: Colors.white, borderRadius: 16,
    padding: 16, marginBottom: 10,
    shadowColor: Colors.shadow.elevated, shadowOffset: { width: 0, height: 2 }, shadowOpacity: 1, shadowRadius: 6, elevation: 2,
  },
  cartItemName: { fontSize: 15, fontWeight: "700", color: Colors.black },
  cartItemPrice: { fontSize: 12, color: Colors.gray[400], marginTop: 2 },
  cartItemTotal: { fontSize: 16, fontWeight: "800", color: Colors.primary, marginLeft: 12, minWidth: 60, textAlign: "right" },
  qtyRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  qtyBtn: { width: 32, height: 32, borderRadius: 10, backgroundColor: Colors.card.orange, alignItems: "center", justifyContent: "center" },
  qtyBtnText: { fontSize: 16, fontWeight: "700", color: Colors.primary },
  qtyText: { fontSize: 16, fontWeight: "700", color: Colors.black, minWidth: 24, textAlign: "center" },

  totalCard: {
    backgroundColor: Colors.white, borderRadius: 20, padding: 20, alignItems: "center", marginTop: 8,
    shadowColor: Colors.shadow.card, shadowOffset: { width: 0, height: 4 }, shadowOpacity: 1, shadowRadius: 12, elevation: 3,
  },
  totalLabel: { fontSize: 14, fontWeight: "600", color: Colors.gray[500] },
  totalValue: { fontSize: 28, fontWeight: "800", color: Colors.primary, marginTop: 4 },
  totalSub: { fontSize: 13, color: Colors.gray[400], marginTop: 4 },

  bottomBar: { flexDirection: "row", padding: 16, gap: 12, backgroundColor: Colors.background },
  clearBtn: { paddingVertical: 16, paddingHorizontal: 20, borderRadius: 16, backgroundColor: Colors.gray[100], justifyContent: "center" },
  clearBtnText: { fontSize: 14, fontWeight: "600", color: Colors.gray[600] },
  nextBtn: { flex: 1 },
  nextBtnGradient: { paddingVertical: 16, borderRadius: 16, alignItems: "center", shadowColor: Colors.shadow.primary, shadowOffset: { width: 0, height: 4 }, shadowOpacity: 1, shadowRadius: 12, elevation: 4 },
  nextBtnText: { fontSize: 16, fontWeight: "700", color: Colors.white },

  formCard: { backgroundColor: Colors.white, borderRadius: 20, padding: 20, shadowColor: Colors.shadow.elevated, shadowOffset: { width: 0, height: 2 }, shadowOpacity: 1, shadowRadius: 8, elevation: 2 },
  formLabel: { fontSize: 13, fontWeight: "600", color: Colors.gray[600], marginBottom: 6, marginTop: 14 },
  formInput: {
    backgroundColor: Colors.background, borderRadius: 14, paddingHorizontal: 16, paddingVertical: 14,
    fontSize: 15, color: Colors.black, borderWidth: 1, borderColor: Colors.gray[200],
  },
  phoneRow: { flexDirection: "row", alignItems: "center" },

  payMethodRow: { flexDirection: "row", gap: 12 },
  payMethodCard: {
    flex: 1, alignItems: "center", paddingVertical: 20, borderRadius: 16,
    backgroundColor: Colors.white, borderWidth: 2, borderColor: Colors.gray[200],
  },
  payMethodActive: { borderColor: Colors.primary, backgroundColor: Colors.card.orange },
  payMethodIcon: { fontSize: 28, marginBottom: 8 },
  payMethodLabel: { fontSize: 14, fontWeight: "600", color: Colors.gray[500] },
  payMethodLabelActive: { color: Colors.primary },

  confirmRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: Colors.gray[100] },
  confirmLabel: { fontSize: 14, color: Colors.gray[500] },
  confirmValue: { fontSize: 15, fontWeight: "700", color: Colors.black },
})
