import { useState, useCallback, useRef, useMemo } from "react"
import {
  View, Text, StyleSheet, ScrollView, RefreshControl, TouchableOpacity,
  TextInput, ActivityIndicator, Dimensions, KeyboardAvoidingView, Platform,
  Animated, FlatList,
} from "react-native"
import { LinearGradient } from "expo-linear-gradient"
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query"
import api from "@/lib/api"
import { Colors } from "@/constants/Colors"
import Toast from "react-native-toast-message"

const { width } = Dimensions.get("window")
const CARD_W = (width - 48 - 12) / 2
const fmt = (n: number) => `₹${n.toLocaleString("hi-IN")}`

type SevaService = { name: string; price: string | number; description?: string; category?: string; visibility?: string }
type CartItem = { service: SevaService; quantity: number }
type DevoteeInfo = { name: string; phone: string; email?: string; gotra?: string }
type BookingResult = { id: string; orderId: string; bookingNumber?: string; amount: number; status: string; customerName: string; items: Array<{ name: string; price: number; quantity: number }> }
type Step = "SERVICES" | "CART" | "DEVOTEE" | "PAYMENT" | "DONE"

// ── Service Card (POS style with +/- on card) ──
function ServiceCard({ service, qty, onAdd, onPlus, onMinus }: {
  service: SevaService; qty: number; onAdd: () => void; onPlus: () => void; onMinus: () => void
}) {
  const inCart = qty > 0
  return (
    <View style={[s.sCard, inCart && s.sCardActive]}>
      {inCart && <View style={s.sCheckMark}><Text style={s.sCheckText}>✓</Text></View>}
      <View style={s.sIconCircle}>
        <Text style={s.sIconText}>🙏</Text>
      </View>
      <Text style={s.sName} numberOfLines={2}>{service.name}</Text>
      <Text style={s.sPrice}>{fmt(Number(service.price))}</Text>

      {inCart ? (
        <View style={s.sQtyRow}>
          <TouchableOpacity style={s.sQtyBtn} onPress={onMinus} activeOpacity={0.7}>
            <Text style={s.sQtyBtnText}>−</Text>
          </TouchableOpacity>
          <Text style={s.sQtyVal}>{qty}</Text>
          <TouchableOpacity style={[s.sQtyBtn, s.sQtyBtnPlus]} onPress={onPlus} activeOpacity={0.7}>
            <Text style={[s.sQtyBtnText, { color: Colors.white }]}>+</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <TouchableOpacity style={s.sAddBtn} onPress={onAdd} activeOpacity={0.7}>
          <Text style={s.sAddBtnText}>+ जोड़ें</Text>
        </TouchableOpacity>
      )}
    </View>
  )
}

// ── Cart Item Row ──
function CartRow({ item, onPlus, onMinus, onRemove }: {
  item: CartItem; onPlus: () => void; onMinus: () => void; onRemove: () => void
}) {
  return (
    <View style={s.cRow}>
      <View style={s.cIconWrap}><Text style={{ fontSize: 20 }}>🙏</Text></View>
      <View style={{ flex: 1, marginLeft: 12 }}>
        <Text style={s.cName} numberOfLines={1}>{item.service.name}</Text>
        <Text style={s.cSub}>{fmt(Number(item.service.price))} × {item.quantity}</Text>
      </View>
      <View style={s.cQtyRow}>
        <TouchableOpacity style={s.cQtyBtn} onPress={item.quantity > 1 ? onMinus : onRemove}>
          <Text style={s.cQtyBtnText}>{item.quantity > 1 ? "−" : "🗑"}</Text>
        </TouchableOpacity>
        <Text style={s.cQtyVal}>{item.quantity}</Text>
        <TouchableOpacity style={[s.cQtyBtn, { backgroundColor: Colors.primary }]} onPress={onPlus}>
          <Text style={[s.cQtyBtnText, { color: Colors.white }]}>+</Text>
        </TouchableOpacity>
      </View>
      <Text style={s.cTotal}>{fmt(Number(item.service.price) * item.quantity)}</Text>
    </View>
  )
}

// ── Category Chip ──
function Chip({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  return (
    <TouchableOpacity
      style={[s.chip, active && s.chipActive]}
      onPress={onPress}
      activeOpacity={0.7}
    >
      <Text style={[s.chipText, active && s.chipTextActive]}>{label}</Text>
    </TouchableOpacity>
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
  const [category, setCategory] = useState("all")
  const scrollRef = useRef<ScrollView>(null)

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
    setRefreshing(true); await refetch(); setRefreshing(false)
  }, [refetch])

  const available = useMemo(() => (services || []).filter(sv => {
    if ((sv.category || "").toLowerCase() === "shringar") return false
    if ((sv.visibility || "both") === "website") return false
    return true
  }), [services])

  const categories = useMemo(() => {
    const cats = new Set(available.map(sv => sv.category || "other"))
    return ["all", ...Array.from(cats)]
  }, [available])

  const catLabels: Record<string, string> = { all: "सभी", puja: "पूजा", havan: "हवन", prasad: "प्रसाद", other: "अन्य", donation: "दान" }

  const filtered = useMemo(() => available.filter(sv => {
    if (category !== "all" && (sv.category || "other") !== category) return false
    if (search) return sv.name.toLowerCase().includes(search.toLowerCase())
    return true
  }), [available, category, search])

  const total = cart.reduce((sum, c) => sum + Number(c.service.price) * c.quantity, 0)
  const totalItems = cart.reduce((sum, c) => sum + c.quantity, 0)

  const getQty = (name: string) => cart.find(c => c.service.name === name)?.quantity || 0

  const addToCart = (service: SevaService) => {
    setCart(prev => {
      const idx = prev.findIndex(c => c.service.name === service.name)
      if (idx >= 0) { const n = [...prev]; n[idx] = { ...n[idx], quantity: n[idx].quantity + 1 }; return n }
      return [...prev, { service, quantity: 1 }]
    })
    Toast.show({ type: "success", text1: `${service.name} जोड़ा गया`, visibilityTime: 1000, topOffset: 60 })
  }

  const plusItem = (name: string) => setCart(prev => {
    const n = [...prev]; const i = n.findIndex(c => c.service.name === name)
    if (i >= 0) n[i] = { ...n[i], quantity: n[i].quantity + 1 }; return n
  })

  const minusItem = (name: string) => setCart(prev => {
    const n = [...prev]; const i = n.findIndex(c => c.service.name === name)
    if (i >= 0) { if (n[i].quantity > 1) n[i] = { ...n[i], quantity: n[i].quantity - 1 }; else return prev.filter((_, j) => j !== i) }
    return n
  })

  const removeItem = (idx: number) => setCart(prev => prev.filter((_, j) => j !== idx))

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
    } catch {}
    finally { setLookingUp(false) }
  }

  const handleSubmit = async () => {
    if (!devotee.name.trim() || !devotee.phone.trim()) {
      Toast.show({ type: "error", text1: "नाम और फ़ोन आवश्यक है", topOffset: 60 }); return
    }
    try {
      const result = await createBooking.mutateAsync({
        customer: { name: devotee.name.trim(), phone: devotee.phone.trim(), email: devotee.email, gotra: devotee.gotra },
        items: cart.map(c => ({ name: c.service.name, price: Number(c.service.price), quantity: c.quantity })),
        paymentMethod, paymentStatus: "PAID", transactionRef: transactionRef || undefined,
      })
      setBooking(result); setStep("DONE")
    } catch (err: any) {
      Toast.show({ type: "error", text1: "बुकिंग विफल", text2: err?.response?.data?.message || err?.message, topOffset: 60 })
    }
  }

  const handleNewBooking = () => {
    setCart([]); setDevotee({ name: "", phone: "", email: "", gotra: "" })
    setPaymentMethod("CASH"); setTransactionRef(""); setBooking(null); setStep("SERVICES")
  }

  const goTo = (st: Step) => { setStep(st); scrollRef.current?.scrollTo({ y: 0, animated: true }) }

  // ════════════════════════════════════════════
  //   STEP 1: SERVICE GRID (POS Style)
  // ════════════════════════════════════════════
  if (step === "SERVICES") {
    return (
      <View style={s.root}>
        {/* Header */}
        <View style={s.headerBar}>
          <Text style={s.headerTitle}>सेवा काउंटर</Text>
          {totalItems > 0 && (
            <TouchableOpacity style={s.headerCartBtn} onPress={() => goTo("CART")}>
              <Text style={s.headerCartIcon}>🛒</Text>
              <View style={s.headerCartBadge}><Text style={s.headerCartBadgeText}>{totalItems}</Text></View>
            </TouchableOpacity>
          )}
        </View>

        {/* Search */}
        <View style={s.searchWrap}>
          <Text style={s.searchIcon}>🔍</Text>
          <TextInput
            style={s.searchInput}
            placeholder="सेवा खोजें..."
            placeholderTextColor={Colors.gray[400]}
            value={search}
            onChangeText={setSearch}
          />
          {search.length > 0 && (
            <TouchableOpacity onPress={() => setSearch("")} style={s.searchClear}>
              <Text style={{ color: Colors.gray[400], fontSize: 16 }}>✕</Text>
            </TouchableOpacity>
          )}
        </View>

        {/* Category Chips */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.chipRow}>
          {categories.map(cat => (
            <Chip key={cat} label={catLabels[cat] || cat} active={category === cat} onPress={() => setCategory(cat)} />
          ))}
        </ScrollView>

        {/* Grid */}
        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={s.grid}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={Colors.primary} />}
        >
          {isLoading ? (
            <View style={s.centerBox}><ActivityIndicator size="large" color={Colors.primary} /></View>
          ) : filtered.length === 0 ? (
            <View style={s.centerBox}><Text style={s.emptyText}>कोई सेवा नहीं मिली</Text></View>
          ) : (
            filtered.map((sv, i) => (
              <ServiceCard
                key={i}
                service={sv}
                qty={getQty(sv.name)}
                onAdd={() => addToCart(sv)}
                onPlus={() => plusItem(sv.name)}
                onMinus={() => minusItem(sv.name)}
              />
            ))
          )}
          <View style={{ height: totalItems > 0 ? 90 : 20, width: "100%" }} />
        </ScrollView>

        {/* Floating Cart Bar */}
        {totalItems > 0 && (
          <View style={s.fabWrap}>
            <TouchableOpacity activeOpacity={0.9} onPress={() => goTo("CART")}>
              <LinearGradient colors={[Colors.gradient.start, Colors.gradient.end]} style={s.fab} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }}>
                <View style={s.fabLeft}>
                  <View style={s.fabBadge}><Text style={s.fabBadgeText}>{totalItems}</Text></View>
                  <Text style={s.fabItemsText}>{totalItems === 1 ? "1 Item" : `${totalItems} Items`}</Text>
                </View>
                <Text style={s.fabTotal}>{fmt(total)}</Text>
                <View style={s.fabNextBtn}><Text style={s.fabNextText}>Next →</Text></View>
              </LinearGradient>
            </TouchableOpacity>
          </View>
        )}
      </View>
    )
  }

  // ════════════════════════════════════════════
  //   STEP 2: CART
  // ════════════════════════════════════════════
  if (step === "CART") {
    return (
      <View style={s.root}>
        <View style={s.headerBar}>
          <TouchableOpacity onPress={() => goTo("SERVICES")}><Text style={s.backArrow}>← </Text></TouchableOpacity>
          <Text style={s.headerTitle}>आपकी कार्ट</Text>
          <TouchableOpacity onPress={() => { setCart([]); goTo("SERVICES") }}>
            <Text style={s.clearText}>Clear Items</Text>
          </TouchableOpacity>
        </View>

        <ScrollView ref={scrollRef} style={{ flex: 1 }} contentContainerStyle={{ padding: 16 }}>
          {cart.map((item, i) => (
            <CartRow
              key={i} item={item}
              onPlus={() => plusItem(item.service.name)}
              onMinus={() => minusItem(item.service.name)}
              onRemove={() => removeItem(i)}
            />
          ))}

          {/* Billing Summary */}
          <View style={s.billCard}>
            <Text style={s.billTitle}>Billing Items ({totalItems})</Text>
            <View style={s.billDivider} />
            {cart.map((item, i) => (
              <View key={i} style={s.billRow}>
                <Text style={s.billItemName}>{item.service.name} × {item.quantity}</Text>
                <Text style={s.billItemAmt}>{fmt(Number(item.service.price) * item.quantity)}</Text>
              </View>
            ))}
            <View style={s.billDivider} />
            <View style={s.billRow}>
              <Text style={s.billTotalLabel}>Total Amount</Text>
              <Text style={s.billTotalAmt}>{fmt(total)}</Text>
            </View>
          </View>
        </ScrollView>

        <View style={s.bottomActions}>
          <TouchableOpacity style={s.continueBtn} onPress={() => goTo("DEVOTEE")} activeOpacity={0.85}>
            <LinearGradient colors={[Colors.gradient.start, Colors.gradient.end]} style={s.continueBtnInner} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }}>
              <Text style={s.continueBtnText}>Continue Billing →</Text>
            </LinearGradient>
          </TouchableOpacity>
        </View>
      </View>
    )
  }

  // ════════════════════════════════════════════
  //   STEP 3: DEVOTEE DETAILS
  // ════════════════════════════════════════════
  if (step === "DEVOTEE") {
    return (
      <KeyboardAvoidingView style={s.root} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <View style={s.headerBar}>
          <TouchableOpacity onPress={() => goTo("CART")}><Text style={s.backArrow}>← </Text></TouchableOpacity>
          <Text style={s.headerTitle}>भक्त विवरण</Text>
          <View />
        </View>

        <ScrollView ref={scrollRef} style={{ flex: 1 }} contentContainerStyle={{ padding: 16 }} keyboardShouldPersistTaps="handled">
          <View style={s.formCard}>
            <Text style={s.fLabel}>फ़ोन नंबर *</Text>
            <View style={s.phoneRow}>
              <TextInput
                style={[s.fInput, { flex: 1 }]}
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

            <Text style={s.fLabel}>नाम *</Text>
            <TextInput style={s.fInput} placeholder="भक्त का नाम" placeholderTextColor={Colors.gray[400]} value={devotee.name} onChangeText={v => setDevotee(d => ({ ...d, name: v }))} />

            <Text style={s.fLabel}>ईमेल</Text>
            <TextInput style={s.fInput} placeholder="email@example.com" placeholderTextColor={Colors.gray[400]} keyboardType="email-address" autoCapitalize="none" value={devotee.email} onChangeText={v => setDevotee(d => ({ ...d, email: v }))} />

            <Text style={s.fLabel}>गोत्र</Text>
            <TextInput style={s.fInput} placeholder="गोत्र" placeholderTextColor={Colors.gray[400]} value={devotee.gotra} onChangeText={v => setDevotee(d => ({ ...d, gotra: v }))} />
          </View>
        </ScrollView>

        <View style={s.bottomActions}>
          <TouchableOpacity style={s.continueBtn} onPress={() => {
            if (!devotee.name.trim() || !devotee.phone.trim()) { Toast.show({ type: "error", text1: "नाम और फ़ोन आवश्यक है", topOffset: 60 }); return }
            goTo("PAYMENT")
          }} activeOpacity={0.85}>
            <LinearGradient colors={[Colors.gradient.start, Colors.gradient.end]} style={s.continueBtnInner} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }}>
              <Text style={s.continueBtnText}>भुगतान करें → {fmt(total)}</Text>
            </LinearGradient>
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    )
  }

  // ════════════════════════════════════════════
  //   STEP 4: PAYMENT
  // ════════════════════════════════════════════
  if (step === "PAYMENT") {
    const methods = [
      { key: "CASH", label: "नकद", icon: "💵" },
      { key: "UPI", label: "UPI", icon: "📱" },
      { key: "CARD", label: "कार्ड", icon: "💳" },
    ]
    return (
      <KeyboardAvoidingView style={s.root} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <View style={s.headerBar}>
          <TouchableOpacity onPress={() => goTo("DEVOTEE")}><Text style={s.backArrow}>← </Text></TouchableOpacity>
          <Text style={s.headerTitle}>Confirm Sale</Text>
          <View />
        </View>

        <ScrollView ref={scrollRef} style={{ flex: 1 }} contentContainerStyle={{ padding: 16 }} keyboardShouldPersistTaps="handled">
          {/* Amount Card */}
          <View style={s.amtCard}>
            <Text style={s.amtLabel}>Total Amount</Text>
            <Text style={s.amtValue}>{fmt(total)}</Text>
            <Text style={s.amtSub}>{devotee.name} · {totalItems} सेवाएं</Text>
          </View>

          {/* Payment Mode */}
          <Text style={s.sectionLabel}>Payment Mode</Text>
          <View style={s.payRow}>
            {methods.map(m => (
              <TouchableOpacity
                key={m.key}
                style={[s.payCard, paymentMethod === m.key && s.payCardActive]}
                onPress={() => setPaymentMethod(m.key)}
                activeOpacity={0.7}
              >
                <Text style={s.payIcon}>{m.icon}</Text>
                <Text style={[s.payLabel, paymentMethod === m.key && s.payLabelActive]}>{m.label}</Text>
              </TouchableOpacity>
            ))}
          </View>

          {paymentMethod !== "CASH" && (
            <View style={s.formCard}>
              <Text style={s.fLabel}>ट्रांज़ैक्शन रेफ़रेंस</Text>
              <TextInput style={s.fInput} placeholder="रेफ़रेंस नंबर" placeholderTextColor={Colors.gray[400]} value={transactionRef} onChangeText={setTransactionRef} />
            </View>
          )}

          {/* Items Summary */}
          <View style={[s.billCard, { marginTop: 16 }]}>
            <Text style={s.billTitle}>Billing Items ({totalItems})</Text>
            <View style={s.billDivider} />
            {cart.map((item, i) => (
              <View key={i} style={s.billRow}>
                <Text style={s.billItemName}>{item.service.name} × {item.quantity}</Text>
                <Text style={s.billItemAmt}>{fmt(Number(item.service.price) * item.quantity)}</Text>
              </View>
            ))}
            <View style={s.billDivider} />
            <View style={s.billRow}>
              <Text style={s.billTotalLabel}>Total</Text>
              <Text style={s.billTotalAmt}>{fmt(total)}</Text>
            </View>
          </View>
        </ScrollView>

        <View style={s.bottomActions2}>
          <TouchableOpacity style={s.cancelBtn} onPress={() => goTo("DEVOTEE")}>
            <Text style={s.cancelBtnText}>Cancel</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[s.saveBtn, createBooking.isPending && { opacity: 0.6 }]}
            onPress={handleSubmit}
            disabled={createBooking.isPending}
            activeOpacity={0.85}
          >
            {createBooking.isPending ? (
              <ActivityIndicator color={Colors.white} />
            ) : (
              <Text style={s.saveBtnText}>Save Item</Text>
            )}
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    )
  }

  // ════════════════════════════════════════════
  //   STEP 5: CONFIRMATION (Receipt)
  // ════════════════════════════════════════════
  return (
    <View style={s.root}>
      <View style={[s.headerBar, { backgroundColor: Colors.success }]}>
        <View />
        <Text style={[s.headerTitle, { color: Colors.white }]}>✓ बुकिंग सफल</Text>
        <View />
      </View>

      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 16 }}>
        <View style={s.receiptCard}>
          <View style={s.receiptHeader}>
            <Text style={s.receiptTemple}>श्री त्रिपुरा सुंदरी मंदिर</Text>
            <Text style={s.receiptSubtitle}>Seva Receipt</Text>
          </View>

          <View style={s.receiptDivider} />

          <View style={s.receiptRow}><Text style={s.receiptLabel}>Order</Text><Text style={s.receiptVal}>#{booking?.bookingNumber || booking?.orderId}</Text></View>
          <View style={s.receiptRow}><Text style={s.receiptLabel}>Cashier</Text><Text style={s.receiptVal}>{devotee.name}</Text></View>
          <View style={s.receiptRow}><Text style={s.receiptLabel}>Payment</Text><Text style={s.receiptVal}>{paymentMethod}</Text></View>

          <View style={s.receiptDivider} />

          <Text style={s.receiptItemsTitle}>Products {booking?.items?.length || 0}</Text>
          {booking?.items?.map((item, i) => (
            <View key={i} style={s.receiptRow}>
              <Text style={s.receiptLabel}>× {item.quantity}  {item.name}</Text>
              <Text style={s.receiptVal}>{fmt(item.price * item.quantity)}</Text>
            </View>
          ))}

          <View style={s.receiptDivider} />

          <View style={s.receiptRow}>
            <Text style={s.receiptTotalLabel}>Total</Text>
            <Text style={s.receiptTotalVal}>{fmt(booking?.amount || 0)}</Text>
          </View>

          <View style={s.receiptRow}>
            <Text style={[s.receiptLabel, { color: Colors.success }]}>Paid</Text>
            <Text style={[s.receiptVal, { color: Colors.success, fontWeight: "800" }]}>{fmt(booking?.amount || 0)}</Text>
          </View>

          <View style={s.receiptFooter}>
            <Text style={s.receiptFooterText}>Powered by PlaceGo.online</Text>
          </View>
        </View>
      </ScrollView>

      <View style={s.bottomActions2}>
        <TouchableOpacity style={s.cancelBtn} onPress={handleNewBooking}>
          <Text style={s.cancelBtnText}>Return to order</Text>
        </TouchableOpacity>
        <TouchableOpacity style={s.saveBtn} onPress={handleNewBooking} activeOpacity={0.85}>
          <Text style={s.saveBtnText}>+ नई बुकिंग</Text>
        </TouchableOpacity>
      </View>
    </View>
  )
}

// ════════════════════════════════════════════
//   STYLES
// ════════════════════════════════════════════
const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#F5F5F0" },

  // Header
  headerBar: {
    flexDirection: "row", alignItems: "center", justifyContent: "space-between",
    paddingHorizontal: 16, paddingTop: 12, paddingBottom: 14,
    backgroundColor: Colors.white, borderBottomWidth: 1, borderBottomColor: Colors.gray[100],
  },
  headerTitle: { fontSize: 18, fontWeight: "800", color: Colors.black },
  headerCartBtn: { position: "relative", padding: 4 },
  headerCartIcon: { fontSize: 24 },
  headerCartBadge: { position: "absolute", top: -2, right: -4, backgroundColor: Colors.primary, borderRadius: 10, minWidth: 20, height: 20, alignItems: "center", justifyContent: "center", paddingHorizontal: 4 },
  headerCartBadgeText: { fontSize: 11, fontWeight: "800", color: Colors.white },
  backArrow: { fontSize: 16, fontWeight: "700", color: Colors.black },
  clearText: { fontSize: 14, fontWeight: "600", color: Colors.primary },

  // Search
  searchWrap: {
    flexDirection: "row", alignItems: "center", marginHorizontal: 16, marginTop: 12,
    backgroundColor: Colors.white, borderRadius: 14, paddingHorizontal: 14,
    borderWidth: 1, borderColor: Colors.gray[200],
  },
  searchIcon: { fontSize: 16, marginRight: 8 },
  searchInput: { flex: 1, paddingVertical: 12, fontSize: 15, color: Colors.black },
  searchClear: { padding: 4 },

  // Category Chips
  chipRow: { paddingHorizontal: 16, paddingVertical: 12, gap: 8 },
  chip: { paddingHorizontal: 18, paddingVertical: 8, borderRadius: 20, backgroundColor: Colors.white, borderWidth: 1.5, borderColor: Colors.gray[200] },
  chipActive: { backgroundColor: Colors.primary, borderColor: Colors.primary },
  chipText: { fontSize: 13, fontWeight: "600", color: Colors.gray[600] },
  chipTextActive: { color: Colors.white },

  // Service Grid
  grid: { flexDirection: "row", flexWrap: "wrap", paddingHorizontal: 16, gap: 12 },
  centerBox: { width: "100%", alignItems: "center", justifyContent: "center", paddingVertical: 60 },
  emptyText: { fontSize: 15, color: Colors.gray[400] },

  // Service Card (POS style)
  sCard: {
    width: CARD_W, backgroundColor: Colors.white, borderRadius: 16, padding: 14,
    borderWidth: 1.5, borderColor: Colors.gray[100],
    shadowColor: "rgba(0,0,0,0.04)", shadowOffset: { width: 0, height: 2 }, shadowOpacity: 1, shadowRadius: 8, elevation: 2,
  },
  sCardActive: { borderColor: Colors.primary, backgroundColor: "#FFF8F3" },
  sCheckMark: { position: "absolute", top: 8, right: 8, width: 22, height: 22, borderRadius: 11, backgroundColor: Colors.success, alignItems: "center", justifyContent: "center" },
  sCheckText: { fontSize: 12, color: Colors.white, fontWeight: "700" },
  sIconCircle: { width: 44, height: 44, borderRadius: 22, backgroundColor: Colors.card.orange, alignItems: "center", justifyContent: "center", marginBottom: 10 },
  sIconText: { fontSize: 22 },
  sName: { fontSize: 13, fontWeight: "700", color: Colors.black, marginBottom: 4, lineHeight: 18 },
  sPrice: { fontSize: 16, fontWeight: "800", color: Colors.primary, marginBottom: 10 },
  sAddBtn: { backgroundColor: Colors.card.orange, borderRadius: 10, paddingVertical: 8, alignItems: "center", borderWidth: 1, borderColor: Colors.primaryBorder },
  sAddBtnText: { fontSize: 13, fontWeight: "700", color: Colors.primary },
  sQtyRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  sQtyBtn: { width: 34, height: 34, borderRadius: 10, backgroundColor: Colors.gray[100], alignItems: "center", justifyContent: "center" },
  sQtyBtnPlus: { backgroundColor: Colors.primary },
  sQtyBtnText: { fontSize: 18, fontWeight: "700", color: Colors.black },
  sQtyVal: { fontSize: 16, fontWeight: "800", color: Colors.black },

  // Floating Cart Bar
  fabWrap: { position: "absolute", bottom: 16, left: 16, right: 16 },
  fab: {
    flexDirection: "row", alignItems: "center", paddingVertical: 14, paddingHorizontal: 16,
    borderRadius: 16, shadowColor: "rgba(249,115,22,0.3)", shadowOffset: { width: 0, height: 6 }, shadowOpacity: 1, shadowRadius: 16, elevation: 8,
  },
  fabLeft: { flexDirection: "row", alignItems: "center", flex: 1, gap: 10 },
  fabBadge: { backgroundColor: Colors.white, width: 26, height: 26, borderRadius: 13, alignItems: "center", justifyContent: "center" },
  fabBadgeText: { fontSize: 13, fontWeight: "800", color: Colors.primary },
  fabItemsText: { fontSize: 14, fontWeight: "600", color: "rgba(255,255,255,0.9)" },
  fabTotal: { fontSize: 16, fontWeight: "800", color: Colors.white, marginRight: 12 },
  fabNextBtn: { backgroundColor: "rgba(255,255,255,0.25)", paddingHorizontal: 14, paddingVertical: 8, borderRadius: 10 },
  fabNextText: { fontSize: 13, fontWeight: "700", color: Colors.white },

  // Cart Item Row
  cRow: {
    flexDirection: "row", alignItems: "center", backgroundColor: Colors.white, borderRadius: 14,
    padding: 14, marginBottom: 10, borderWidth: 1, borderColor: Colors.gray[100],
  },
  cIconWrap: { width: 40, height: 40, borderRadius: 12, backgroundColor: Colors.card.orange, alignItems: "center", justifyContent: "center" },
  cName: { fontSize: 14, fontWeight: "700", color: Colors.black },
  cSub: { fontSize: 12, color: Colors.gray[400], marginTop: 2 },
  cQtyRow: { flexDirection: "row", alignItems: "center", gap: 4, marginLeft: 8 },
  cQtyBtn: { width: 30, height: 30, borderRadius: 8, backgroundColor: Colors.gray[100], alignItems: "center", justifyContent: "center" },
  cQtyBtnText: { fontSize: 14, fontWeight: "700", color: Colors.black },
  cQtyVal: { fontSize: 14, fontWeight: "800", color: Colors.black, minWidth: 20, textAlign: "center" },
  cTotal: { fontSize: 15, fontWeight: "800", color: Colors.primary, marginLeft: 10, minWidth: 55, textAlign: "right" },

  // Billing Card
  billCard: { backgroundColor: Colors.white, borderRadius: 16, padding: 16, marginTop: 12, borderWidth: 1, borderColor: Colors.gray[100] },
  billTitle: { fontSize: 15, fontWeight: "700", color: Colors.black },
  billDivider: { height: 1, backgroundColor: Colors.gray[100], marginVertical: 10 },
  billRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingVertical: 6 },
  billItemName: { fontSize: 13, color: Colors.gray[600] },
  billItemAmt: { fontSize: 13, fontWeight: "600", color: Colors.black },
  billTotalLabel: { fontSize: 15, fontWeight: "700", color: Colors.black },
  billTotalAmt: { fontSize: 17, fontWeight: "800", color: Colors.primary },

  // Bottom Actions
  bottomActions: { padding: 16, backgroundColor: Colors.white, borderTopWidth: 1, borderTopColor: Colors.gray[100] },
  continueBtn: { borderRadius: 14, overflow: "hidden" },
  continueBtnInner: { paddingVertical: 16, alignItems: "center", borderRadius: 14 },
  continueBtnText: { fontSize: 16, fontWeight: "700", color: Colors.white },

  bottomActions2: { flexDirection: "row", padding: 16, gap: 12, backgroundColor: Colors.white, borderTopWidth: 1, borderTopColor: Colors.gray[100] },
  cancelBtn: { flex: 1, paddingVertical: 16, borderRadius: 14, backgroundColor: Colors.gray[100], alignItems: "center" },
  cancelBtnText: { fontSize: 15, fontWeight: "600", color: Colors.gray[600] },
  saveBtn: { flex: 1, paddingVertical: 16, borderRadius: 14, backgroundColor: Colors.primary, alignItems: "center", shadowColor: "rgba(249,115,22,0.3)", shadowOffset: { width: 0, height: 4 }, shadowOpacity: 1, shadowRadius: 8, elevation: 4 },
  saveBtnText: { fontSize: 15, fontWeight: "700", color: Colors.white },

  // Form
  formCard: { backgroundColor: Colors.white, borderRadius: 16, padding: 16, borderWidth: 1, borderColor: Colors.gray[100] },
  fLabel: { fontSize: 13, fontWeight: "600", color: Colors.gray[600], marginBottom: 6, marginTop: 14 },
  fInput: { backgroundColor: "#F5F5F0", borderRadius: 12, paddingHorizontal: 16, paddingVertical: 13, fontSize: 15, color: Colors.black, borderWidth: 1, borderColor: Colors.gray[200] },
  phoneRow: { flexDirection: "row", alignItems: "center" },

  // Payment
  amtCard: { backgroundColor: Colors.white, borderRadius: 16, padding: 24, alignItems: "center", borderWidth: 1, borderColor: Colors.gray[100] },
  amtLabel: { fontSize: 14, fontWeight: "600", color: Colors.gray[500] },
  amtValue: { fontSize: 36, fontWeight: "800", color: Colors.primary, marginTop: 4 },
  amtSub: { fontSize: 13, color: Colors.gray[400], marginTop: 6 },
  sectionLabel: { fontSize: 14, fontWeight: "700", color: Colors.black, marginTop: 20, marginBottom: 10 },
  payRow: { flexDirection: "row", gap: 10 },
  payCard: { flex: 1, alignItems: "center", paddingVertical: 18, borderRadius: 14, backgroundColor: Colors.white, borderWidth: 2, borderColor: Colors.gray[200] },
  payCardActive: { borderColor: Colors.primary, backgroundColor: Colors.card.orange },
  payIcon: { fontSize: 26, marginBottom: 6 },
  payLabel: { fontSize: 13, fontWeight: "600", color: Colors.gray[500] },
  payLabelActive: { color: Colors.primary },

  // Receipt
  receiptCard: { backgroundColor: Colors.white, borderRadius: 16, padding: 20, borderWidth: 1, borderColor: Colors.gray[100] },
  receiptHeader: { alignItems: "center", marginBottom: 4 },
  receiptTemple: { fontSize: 16, fontWeight: "800", color: Colors.black },
  receiptSubtitle: { fontSize: 12, color: Colors.gray[400], marginTop: 2 },
  receiptDivider: { height: 1, backgroundColor: Colors.gray[200], marginVertical: 12, borderStyle: "dashed" as any },
  receiptRow: { flexDirection: "row", justifyContent: "space-between", paddingVertical: 5 },
  receiptLabel: { fontSize: 13, color: Colors.gray[500] },
  receiptVal: { fontSize: 13, fontWeight: "600", color: Colors.black },
  receiptItemsTitle: { fontSize: 14, fontWeight: "700", color: Colors.black, marginBottom: 6 },
  receiptTotalLabel: { fontSize: 15, fontWeight: "800", color: Colors.black },
  receiptTotalVal: { fontSize: 17, fontWeight: "800", color: Colors.primary },
  receiptFooter: { alignItems: "center", marginTop: 16 },
  receiptFooterText: { fontSize: 11, color: Colors.gray[300] },
})
