import { useState, useRef } from "react"
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity,
  TextInput, ActivityIndicator, Dimensions, KeyboardAvoidingView, Platform, StatusBar,
  type ScrollViewInstance,
} from "react-native"
import { LinearGradient } from "expo-linear-gradient"
import { useMutation } from "@tanstack/react-query"
import api from "@/lib/api"
import { Colors } from "@/constants/Colors"
import Toast from "react-native-toast-message"
import { router } from "expo-router"

const { width } = Dimensions.get("window")
const fmt = (n: number) => `₹${n.toLocaleString("hi-IN")}`

type Step = "DONOR" | "PURPOSE" | "PAYMENT" | "COUNTING" | "AMOUNT" | "VERIFY" | "RECEIPT"

type DonationResult = {
  id: string; receiptNumber: string; donorName: string; donorPhone?: string
  totalAmount: number; purpose: string; paymentMethod: string; createdAt: string
  staffName?: string
}

const PURPOSES = [
  { key: "general", label: "सामान्य दान", emoji: "🙏" },
  { key: "construction", label: "मंदिर निर्माण एवं विकास", emoji: "🏗️" },
  { key: "maintenance", label: "मंदिर रखरखाव", emoji: "🔧" },
  { key: "mata_charan", label: "माता रानी के चरणों में समर्पण", emoji: "🙇" },
  { key: "puja", label: "पूजा एवं धार्मिक अनुष्ठान", emoji: "🕯️" },
  { key: "navratri", label: "नवरात्रि उत्सव", emoji: "🎉" },
  { key: "bhog", label: "भोग एवं प्रसाद सेवा", emoji: "🍲" },
  { key: "anna_kshetra", label: "अन्न क्षेत्र", emoji: "🌾" },
  { key: "gau_seva", label: "गौ सेवा", emoji: "🐄" },
  { key: "other", label: "अन्य विशेष अवसर", emoji: "✨" },
]

const PURPOSE_MAP: Record<string, string> = Object.fromEntries(PURPOSES.map(p => [p.key, p.label]))

const PAYMENT_METHODS = [
  { key: "CASH", label: "नकद", sub: "नोट एवं सिक्के गिनें", icon: "💵" },
  { key: "UPI", label: "UPI", sub: "GPay, PhonePe, Paytm आदि", icon: "📱" },
  { key: "POS", label: "POS / कार्ड", sub: "कार्ड स्वाइप / POS मशीन", icon: "💳" },
  { key: "CHEQUE", label: "चेक", sub: "बैंक चेक से दान", icon: "📄" },
  { key: "DD", label: "डिमांड ड्राफ्ट", sub: "बैंक DD से दान", icon: "🏛️" },
]

const PAY_LABEL: Record<string, string> = { CASH: "नकद", UPI: "UPI", POS: "POS/कार्ड", CHEQUE: "चेक", DD: "डिमांड ड्राफ्ट" }

const NOTE_DENOMS = [500, 200, 100, 50, 20, 10]
const COIN_DENOMS = [20, 10, 5, 2, 1]

export default function CashDaanScreen() {
  const scrollRef = useRef<ScrollViewInstance>(null)
  const [step, setStep] = useState<Step>("DONOR")

  const [donorName, setDonorName] = useState("")
  const [donorPhone, setDonorPhone] = useState("")
  const [donorAddress, setDonorAddress] = useState("")
  const [purpose, setPurpose] = useState("")
  const [customPurpose, setCustomPurpose] = useState("")
  const [paymentMethod, setPaymentMethod] = useState("")
  const [directAmount, setDirectAmount] = useState("")
  const [transactionRef, setTransactionRef] = useState("")
  const [notes, setNotes] = useState<Record<number, number>>({})
  const [coins, setCoins] = useState<Record<number, number>>({})
  const [donation, setDonation] = useState<DonationResult | null>(null)

  const totalNotes = NOTE_DENOMS.reduce((sum, d) => sum + d * (notes[d] || 0), 0)
  const totalCoins = COIN_DENOMS.reduce((sum, d) => sum + d * (coins[d] || 0), 0)
  const cashTotal = totalNotes + totalCoins
  const grandTotal = paymentMethod === "CASH" ? cashTotal : (parseInt(directAmount, 10) || 0)

  const createDonation = useMutation({
    mutationFn: async (payload: any) => {
      const res = await api.post("/cash-donation", payload)
      return res.data.data as DonationResult
    },
  })

  const goTo = (s: Step) => { setStep(s); scrollRef.current?.scrollTo({ y: 0, animated: true }) }

  const handleSubmit = async () => {
    if (grandTotal <= 0) { Toast.show({ type: "error", text1: "दान राशि शून्य से अधिक होनी चाहिए", topOffset: 60 }); return }
    const payload: any = {
      donorName: donorName.trim() || "अज्ञात दानदाता",
      donorPhone: donorPhone.replace(/\D/g, "") || undefined,
      donorAddress: donorAddress.trim() || undefined,
      purpose,
      customPurpose: purpose === "other" ? customPurpose.trim() : undefined,
      paymentMethod,
    }
    if (paymentMethod === "CASH") {
      const denomObj: any = { notes: {}, coins: {} }
      NOTE_DENOMS.forEach(d => { if (notes[d]) denomObj.notes[d] = notes[d] })
      COIN_DENOMS.forEach(d => { if (coins[d]) denomObj.coins[d] = coins[d] })
      payload.denominations = denomObj
    } else {
      payload.amount = grandTotal
      if (transactionRef.trim()) payload.transactionRef = transactionRef.trim()
    }
    try {
      const result = await createDonation.mutateAsync(payload)
      setDonation(result)
      goTo("RECEIPT")
      Toast.show({ type: "success", text1: "दान सफलतापूर्वक दर्ज!", topOffset: 60 })
    } catch (err: any) {
      Toast.show({ type: "error", text1: "दान दर्ज करने में त्रुटि", text2: err?.response?.data?.message || err?.message, topOffset: 60 })
    }
  }

  const handleNewDonation = () => {
    setDonorName(""); setDonorPhone(""); setDonorAddress("")
    setPurpose(""); setCustomPurpose(""); setPaymentMethod("")
    setDirectAmount(""); setTransactionRef("")
    setNotes({}); setCoins({}); setDonation(null); setStep("DONOR")
  }

  const setNoteCount = (d: number, v: number) => setNotes(prev => ({ ...prev, [d]: Math.max(0, v) }))
  const setCoinCount = (d: number, v: number) => setCoins(prev => ({ ...prev, [d]: Math.max(0, v) }))

  // ═══════════════════════════════════════
  //   STEP 1: DONOR INFO
  // ═══════════════════════════════════════
  if (step === "DONOR") {
    return (
      <KeyboardAvoidingView style={s.root} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <LinearGradient colors={[Colors.gradient.start, Colors.gradient.end]} style={s.header} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }}>
          <TouchableOpacity onPress={() => router.back()} activeOpacity={0.7}>
            <Text style={{ fontSize: 14, color: Colors.white, fontWeight: "700" }}>← वापस</Text>
          </TouchableOpacity>
          <Text style={s.headerTitle}>नकद दान</Text>
          <View style={{ width: 50 }} />
        </LinearGradient>

        <ScrollView ref={scrollRef} style={{ flex: 1 }} contentContainerStyle={{ padding: 16 }} keyboardShouldPersistTaps="handled">
          <View style={s.stepBadge}><Text style={s.stepBadgeText}>1/6 · दानदाता की जानकारी</Text></View>

          <View style={s.formCard}>
            <Text style={s.formLabel}>दानदाता का नाम</Text>
            <TextInput style={s.formInput} placeholder="नाम (वैकल्पिक)" placeholderTextColor={Colors.gray[400]} value={donorName} onChangeText={setDonorName} />

            <Text style={s.formLabel}>मोबाइल नंबर</Text>
            <TextInput style={s.formInput} placeholder="मोबाइल नंबर (वैकल्पिक)" placeholderTextColor={Colors.gray[400]} keyboardType="phone-pad" maxLength={10} value={donorPhone} onChangeText={setDonorPhone} />

            <Text style={s.formLabel}>पता</Text>
            <TextInput style={s.formInput} placeholder="पता (वैकल्पिक)" placeholderTextColor={Colors.gray[400]} value={donorAddress} onChangeText={setDonorAddress} />
          </View>
        </ScrollView>

        <View style={s.bottomBar}>
          <View style={{ flex: 1 }} />
          <TouchableOpacity activeOpacity={0.85} style={{ flex: 1 }} onPress={() => goTo("PURPOSE")}>
            <LinearGradient colors={[Colors.gradient.start, Colors.gradient.end]} style={s.fwdBtn} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }}>
              <Text style={s.fwdBtnText}>आगे बढ़ें →</Text>
            </LinearGradient>
          </TouchableOpacity>
        </View>

        <Footer />
      </KeyboardAvoidingView>
    )
  }

  // ═══════════════════════════════════════
  //   STEP 2: PURPOSE
  // ═══════════════════════════════════════
  if (step === "PURPOSE") {
    return (
      <KeyboardAvoidingView style={s.root} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <LinearGradient colors={[Colors.gradient.start, Colors.gradient.end]} style={s.header} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }}>
          <TouchableOpacity onPress={() => router.back()} activeOpacity={0.7}>
            <Text style={{ fontSize: 14, color: Colors.white, fontWeight: "700" }}>← वापस</Text>
          </TouchableOpacity>
          <Text style={s.headerTitle}>नकद दान</Text>
          <View style={{ width: 50 }} />
        </LinearGradient>

        <ScrollView ref={scrollRef} style={{ flex: 1 }} contentContainerStyle={{ padding: 16 }} keyboardShouldPersistTaps="handled">
          <View style={s.stepBadge}><Text style={s.stepBadgeText}>2/6 · दान का उद्देश्य</Text></View>

          <View style={s.purposeGrid}>
            {PURPOSES.map(p => (
              <TouchableOpacity
                key={p.key}
                style={[s.purposeCard, purpose === p.key && s.purposeCardActive]}
                onPress={() => setPurpose(p.key)}
                activeOpacity={0.7}
              >
                <Text style={s.purposeEmoji}>{p.emoji}</Text>
                <Text style={[s.purposeLabel, purpose === p.key && s.purposeLabelActive]} numberOfLines={2}>{p.label}</Text>
              </TouchableOpacity>
            ))}
          </View>

          {purpose === "other" && (
            <View style={[s.formCard, { marginTop: 12 }]}>
              <Text style={s.formLabel}>विशेष उद्देश्य लिखें</Text>
              <TextInput style={s.formInput} placeholder="उद्देश्य लिखें..." placeholderTextColor={Colors.gray[400]} value={customPurpose} onChangeText={setCustomPurpose} />
            </View>
          )}
        </ScrollView>

        <View style={s.bottomBar}>
          <TouchableOpacity style={s.backBtn} onPress={() => goTo("DONOR")}>
            <Text style={s.backBtnText}>← पीछे जाएं</Text>
          </TouchableOpacity>
          <TouchableOpacity
            activeOpacity={0.85}
            style={[{ flex: 1 }, !purpose && { opacity: 0.5 }]}
            onPress={() => { if (purpose) goTo("PAYMENT") }}
            disabled={!purpose}
          >
            <LinearGradient colors={[Colors.gradient.start, Colors.gradient.end]} style={s.fwdBtn} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }}>
              <Text style={s.fwdBtnText}>आगे बढ़ें →</Text>
            </LinearGradient>
          </TouchableOpacity>
        </View>

        <Footer />
      </KeyboardAvoidingView>
    )
  }

  // ═══════════════════════════════════════
  //   STEP 3: PAYMENT METHOD
  // ═══════════════════════════════════════
  if (step === "PAYMENT") {
    return (
      <View style={s.root}>
        <LinearGradient colors={[Colors.gradient.start, Colors.gradient.end]} style={s.header} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }}>
          <TouchableOpacity onPress={() => router.back()} activeOpacity={0.7}>
            <Text style={{ fontSize: 14, color: Colors.white, fontWeight: "700" }}>← वापस</Text>
          </TouchableOpacity>
          <Text style={s.headerTitle}>नकद दान</Text>
          <View style={{ width: 50 }} />
        </LinearGradient>

        <ScrollView ref={scrollRef} style={{ flex: 1 }} contentContainerStyle={{ padding: 16 }}>
          <View style={s.stepBadge}><Text style={s.stepBadgeText}>3/6 · भुगतान का तरीका</Text></View>

          {PAYMENT_METHODS.map(m => (
            <TouchableOpacity
              key={m.key}
              style={[s.payMethodCard, paymentMethod === m.key && s.payMethodActive]}
              onPress={() => setPaymentMethod(m.key)}
              activeOpacity={0.7}
            >
              <View style={[s.payMethodIcon, paymentMethod === m.key && s.payMethodIconActive]}>
                <Text style={{ fontSize: 22 }}>{m.icon}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[s.payMethodLabel, paymentMethod === m.key && { color: Colors.primary, fontWeight: "800" }]}>{m.label}</Text>
                <Text style={s.payMethodSub}>{m.sub}</Text>
              </View>
              {paymentMethod === m.key && <Text style={{ fontSize: 18, color: Colors.success }}>✓</Text>}
            </TouchableOpacity>
          ))}
        </ScrollView>

        <View style={s.bottomBar}>
          <TouchableOpacity style={s.backBtn} onPress={() => goTo("PURPOSE")}>
            <Text style={s.backBtnText}>← पीछे जाएं</Text>
          </TouchableOpacity>
          <TouchableOpacity
            activeOpacity={0.85}
            style={[{ flex: 1 }, !paymentMethod && { opacity: 0.5 }]}
            onPress={() => {
              if (!paymentMethod) return
              goTo(paymentMethod === "CASH" ? "COUNTING" : "AMOUNT")
            }}
            disabled={!paymentMethod}
          >
            <LinearGradient colors={[Colors.gradient.start, Colors.gradient.end]} style={s.fwdBtn} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }}>
              <Text style={s.fwdBtnText}>आगे बढ़ें →</Text>
            </LinearGradient>
          </TouchableOpacity>
        </View>

        <Footer />
      </View>
    )
  }

  // ═══════════════════════════════════════
  //   STEP 4a: DENOMINATION COUNTING (CASH)
  // ═══════════════════════════════════════
  if (step === "COUNTING") {
    return (
      <View style={s.root}>
        <LinearGradient colors={[Colors.gradient.start, Colors.gradient.end]} style={s.header} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }}>
          <TouchableOpacity onPress={() => router.back()} activeOpacity={0.7}>
            <Text style={{ fontSize: 14, color: Colors.white, fontWeight: "700" }}>← वापस</Text>
          </TouchableOpacity>
          <Text style={s.headerTitle}>नकद दान</Text>
          <View style={{ width: 50 }} />
        </LinearGradient>

        <ScrollView ref={scrollRef} style={{ flex: 1 }} contentContainerStyle={{ padding: 16 }}>
          <View style={s.stepBadge}><Text style={s.stepBadgeText}>4/6 · नोट एवं सिक्के गिनें</Text></View>

          {/* Notes */}
          <Text style={s.denomTitle}>💵 नोट गिनें</Text>
          <View style={s.denomCard}>
            <View style={s.denomHeaderRow}>
              <Text style={[s.denomTh, { flex: 1 }]}>मूल्य</Text>
              <Text style={[s.denomTh, { flex: 1.5, textAlign: "center" }]}>संख्या</Text>
              <Text style={[s.denomTh, { flex: 1, textAlign: "right" }]}>कुल</Text>
            </View>
            {NOTE_DENOMS.map(d => (
              <View key={d} style={s.denomRow}>
                <Text style={[s.denomVal, { flex: 1 }]}>₹{d}</Text>
                <View style={[s.denomStepperWrap, { flex: 1.5 }]}>
                  <TouchableOpacity style={s.denomStepperBtn} onPress={() => setNoteCount(d, (notes[d] || 0) - 1)}>
                    <Text style={s.denomStepperBtnText}>−</Text>
                  </TouchableOpacity>
                  <TextInput
                    style={s.denomStepperInput}
                    keyboardType="numeric"
                    value={String(notes[d] || 0)}
                    onChangeText={v => setNoteCount(d, parseInt(v, 10) || 0)}
                  />
                  <TouchableOpacity style={[s.denomStepperBtn, { backgroundColor: Colors.primary }]} onPress={() => setNoteCount(d, (notes[d] || 0) + 1)}>
                    <Text style={[s.denomStepperBtnText, { color: Colors.white }]}>+</Text>
                  </TouchableOpacity>
                </View>
                <Text style={[s.denomSubtotal, { flex: 1, textAlign: "right" }]}>{fmt(d * (notes[d] || 0))}</Text>
              </View>
            ))}
            <View style={s.denomTotalRow}>
              <Text style={s.denomTotalLabel}>नोट कुल</Text>
              <Text style={s.denomTotalAmt}>{fmt(totalNotes)}</Text>
            </View>
          </View>

          {/* Coins */}
          <Text style={[s.denomTitle, { marginTop: 16 }]}>🪙 सिक्के गिनें</Text>
          <View style={s.denomCard}>
            <View style={s.denomHeaderRow}>
              <Text style={[s.denomTh, { flex: 1 }]}>मूल्य</Text>
              <Text style={[s.denomTh, { flex: 1.5, textAlign: "center" }]}>संख्या</Text>
              <Text style={[s.denomTh, { flex: 1, textAlign: "right" }]}>कुल</Text>
            </View>
            {COIN_DENOMS.map(d => (
              <View key={d} style={s.denomRow}>
                <Text style={[s.denomVal, { flex: 1 }]}>₹{d}</Text>
                <View style={[s.denomStepperWrap, { flex: 1.5 }]}>
                  <TouchableOpacity style={s.denomStepperBtn} onPress={() => setCoinCount(d, (coins[d] || 0) - 1)}>
                    <Text style={s.denomStepperBtnText}>−</Text>
                  </TouchableOpacity>
                  <TextInput
                    style={s.denomStepperInput}
                    keyboardType="numeric"
                    value={String(coins[d] || 0)}
                    onChangeText={v => setCoinCount(d, parseInt(v, 10) || 0)}
                  />
                  <TouchableOpacity style={[s.denomStepperBtn, { backgroundColor: Colors.primary }]} onPress={() => setCoinCount(d, (coins[d] || 0) + 1)}>
                    <Text style={[s.denomStepperBtnText, { color: Colors.white }]}>+</Text>
                  </TouchableOpacity>
                </View>
                <Text style={[s.denomSubtotal, { flex: 1, textAlign: "right" }]}>{fmt(d * (coins[d] || 0))}</Text>
              </View>
            ))}
            <View style={s.denomTotalRow}>
              <Text style={s.denomTotalLabel}>सिक्के कुल</Text>
              <Text style={s.denomTotalAmt}>{fmt(totalCoins)}</Text>
            </View>
          </View>

          {/* Grand Total */}
          <View style={s.grandTotalCard}>
            <Text style={s.grandTotalLabel}>कुल दान राशि</Text>
            <Text style={s.grandTotalAmt}>{fmt(cashTotal)}</Text>
          </View>
        </ScrollView>

        <View style={s.bottomBar}>
          <TouchableOpacity style={s.backBtn} onPress={() => goTo("PAYMENT")}>
            <Text style={s.backBtnText}>← पीछे जाएं</Text>
          </TouchableOpacity>
          <TouchableOpacity
            activeOpacity={0.85}
            style={[{ flex: 1 }, cashTotal <= 0 && { opacity: 0.5 }]}
            onPress={() => { if (cashTotal > 0) goTo("VERIFY") }}
            disabled={cashTotal <= 0}
          >
            <LinearGradient colors={[Colors.gradient.start, Colors.gradient.end]} style={s.fwdBtn} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }}>
              <Text style={s.fwdBtnText}>आगे बढ़ें →</Text>
            </LinearGradient>
          </TouchableOpacity>
        </View>

        <Footer />
      </View>
    )
  }

  // ═══════════════════════════════════════
  //   STEP 4b: AMOUNT (non-cash)
  // ═══════════════════════════════════════
  if (step === "AMOUNT") {
    return (
      <KeyboardAvoidingView style={s.root} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <LinearGradient colors={[Colors.gradient.start, Colors.gradient.end]} style={s.header} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }}>
          <TouchableOpacity onPress={() => router.back()} activeOpacity={0.7}>
            <Text style={{ fontSize: 14, color: Colors.white, fontWeight: "700" }}>← वापस</Text>
          </TouchableOpacity>
          <Text style={s.headerTitle}>नकद दान</Text>
          <View style={{ width: 50 }} />
        </LinearGradient>

        <ScrollView ref={scrollRef} style={{ flex: 1 }} contentContainerStyle={{ padding: 16 }} keyboardShouldPersistTaps="handled">
          <View style={s.stepBadge}><Text style={s.stepBadgeText}>4/6 · दान राशि दर्ज करें</Text></View>

          <View style={s.formCard}>
            <Text style={s.formLabel}>दान राशि (₹) <Text style={{ color: "red" }}>*</Text></Text>
            <TextInput
              style={[s.formInput, { fontSize: 22, fontWeight: "800", textAlign: "center" }]}
              placeholder="₹0"
              placeholderTextColor={Colors.gray[400]}
              keyboardType="numeric"
              value={directAmount}
              onChangeText={setDirectAmount}
            />

            <Text style={s.formLabel}>लेनदेन संदर्भ संख्या</Text>
            <TextInput style={s.formInput} placeholder="रेफ़रेंस नंबर दें" placeholderTextColor={Colors.gray[400]} value={transactionRef} onChangeText={setTransactionRef} />
          </View>
        </ScrollView>

        <View style={s.bottomBar}>
          <TouchableOpacity style={s.backBtn} onPress={() => goTo("PAYMENT")}>
            <Text style={s.backBtnText}>← पीछे जाएं</Text>
          </TouchableOpacity>
          <TouchableOpacity
            activeOpacity={0.85}
            style={[{ flex: 1 }, grandTotal <= 0 && { opacity: 0.5 }]}
            onPress={() => { if (grandTotal > 0) goTo("VERIFY") }}
            disabled={grandTotal <= 0}
          >
            <LinearGradient colors={[Colors.gradient.start, Colors.gradient.end]} style={s.fwdBtn} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }}>
              <Text style={s.fwdBtnText}>आगे बढ़ें →</Text>
            </LinearGradient>
          </TouchableOpacity>
        </View>

        <Footer />
      </KeyboardAvoidingView>
    )
  }

  // ═══════════════════════════════════════
  //   STEP 5: VERIFY
  // ═══════════════════════════════════════
  if (step === "VERIFY") {
    return (
      <View style={s.root}>
        <LinearGradient colors={[Colors.gradient.start, Colors.gradient.end]} style={s.header} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }}>
          <TouchableOpacity onPress={() => router.back()} activeOpacity={0.7}>
            <Text style={{ fontSize: 14, color: Colors.white, fontWeight: "700" }}>← वापस</Text>
          </TouchableOpacity>
          <Text style={s.headerTitle}>नकद दान</Text>
          <View style={{ width: 50 }} />
        </LinearGradient>

        <ScrollView ref={scrollRef} style={{ flex: 1 }} contentContainerStyle={{ padding: 16 }}>
          <View style={s.stepBadge}><Text style={s.stepBadgeText}>5/6 · पुष्टि करें</Text></View>

          {/* Amount Card */}
          <View style={s.verifyAmtCard}>
            <Text style={s.verifyAmtLabel}>कुल दान राशि</Text>
            <Text style={s.verifyAmtValue}>{fmt(grandTotal)}</Text>
          </View>

          {/* Summary */}
          <View style={s.verifyCard}>
            <VerifyRow label="दानदाता" value={donorName.trim() || "अज्ञात दानदाता"} />
            {donorPhone ? <VerifyRow label="मोबाइल" value={donorPhone} /> : null}
            {donorAddress ? <VerifyRow label="पता" value={donorAddress} /> : null}
            <View style={s.verifyDivider} />
            <VerifyRow label="उद्देश्य" value={purpose === "other" ? (customPurpose || "अन्य") : (PURPOSE_MAP[purpose] || purpose)} />
            <VerifyRow label="भुगतान" value={PAY_LABEL[paymentMethod] || paymentMethod} />
            {paymentMethod === "CASH" && (
              <>
                <VerifyRow label="नोट कुल" value={fmt(totalNotes)} />
                <VerifyRow label="सिक्के कुल" value={fmt(totalCoins)} />
              </>
            )}
            {transactionRef ? <VerifyRow label="रेफ़रेंस" value={transactionRef} /> : null}
          </View>
        </ScrollView>

        <View style={s.bottomBar}>
          <TouchableOpacity style={s.backBtn} onPress={() => goTo(paymentMethod === "CASH" ? "COUNTING" : "AMOUNT")}>
            <Text style={s.backBtnText}>← पीछे जाएं</Text>
          </TouchableOpacity>
          <TouchableOpacity
            activeOpacity={0.85}
            style={[{ flex: 1 }, createDonation.isPending && { opacity: 0.5 }]}
            onPress={handleSubmit}
            disabled={createDonation.isPending}
          >
            <LinearGradient colors={[Colors.gradient.start, Colors.gradient.end]} style={s.fwdBtn} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }}>
              {createDonation.isPending ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text style={s.fwdBtnText}>दान की पुष्टि करें ✓</Text>
              )}
            </LinearGradient>
          </TouchableOpacity>
        </View>

        <Footer />
      </View>
    )
  }

  // ═══════════════════════════════════════
  //   STEP 6: RECEIPT
  // ═══════════════════════════════════════
  const receiptDate = donation?.createdAt ? new Date(donation.createdAt).toLocaleString("hi-IN") : new Date().toLocaleString("hi-IN")

  return (
    <View style={s.root}>
      <LinearGradient colors={[Colors.gradient.start, Colors.gradient.end]} style={s.header} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }}>
        <Text style={{ fontSize: 22 }}>🕉️</Text>
        <Text style={s.headerTitle}>नकद दान</Text>
        <View style={{ width: 22 }} />
      </LinearGradient>

      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 16, paddingBottom: 30 }}>
        <View style={s.receiptCard}>
          <View style={{ alignItems: "center", marginBottom: 8 }}>
            <Text style={s.receiptTemple}>श्री त्रिपुरासुन्दरी मंदिर</Text>
            <Text style={s.receiptTempleSub}>व्यवस्थापक मण्डल, बांसवाड़ा (राज.)</Text>
          </View>

          <View style={s.receiptDivider} />

          <Text style={s.receiptInfo}>रसीद संख्या: {donation?.receiptNumber || "—"}    {receiptDate}</Text>
          <Text style={s.receiptInfo}>दानदाता: {donation?.donorName || donorName || "अज्ञात"}</Text>
          {donorPhone ? <Text style={s.receiptInfo}>मोबाइल: {donorPhone}</Text> : null}

          <View style={s.receiptDivider} />

          <VerifyRow label="उद्देश्य" value={purpose === "other" ? (customPurpose || "अन्य") : (PURPOSE_MAP[purpose] || purpose)} />
          <VerifyRow label="भुगतान" value={PAY_LABEL[paymentMethod] || paymentMethod} />

          <View style={s.receiptDivider} />

          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
            <Text style={s.receiptTotalLabel}>कुल दान राशि</Text>
            <Text style={s.receiptTotalAmt}>{fmt(donation?.totalAmount || grandTotal)}</Text>
          </View>

          <View style={s.receiptDivider} />

          <View style={{ flexDirection: "row", alignItems: "center", marginTop: 4 }}>
            <Text style={s.receiptInfo}>स्थिति: </Text>
            <View style={s.successBadge}><Text style={s.successBadgeText}>सफल</Text></View>
          </View>

          <View style={s.receiptDivider} />

          <View style={{ alignItems: "center", marginTop: 4 }}>
            <Text style={s.receiptFootNote}>यह कंप्यूटर जनित रसीद है</Text>
            <Text style={s.receiptFootNote}>श्री त्रिपुरा सुंदरी मंदिर ट्रस्ट, बांसवाड़ा</Text>
          </View>
        </View>

        <TouchableOpacity style={s.printBtn}>
          <Text style={s.printBtnText}>🖨️ रसीद प्रिंट करें</Text>
        </TouchableOpacity>

        <TouchableOpacity activeOpacity={0.85} onPress={handleNewDonation}>
          <LinearGradient colors={["#16a34a", "#22c55e"]} style={s.newBtn} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }}>
            <Text style={s.newBtnText}>+ नया दान दर्ज करें</Text>
          </LinearGradient>
        </TouchableOpacity>
      </ScrollView>

      <Footer />
    </View>
  )
}

function VerifyRow({ label, value }: { label: string; value: string }) {
  return (
    <View style={{ flexDirection: "row", justifyContent: "space-between", paddingVertical: 6 }}>
      <Text style={{ fontSize: 13, color: Colors.gray[500] }}>{label}</Text>
      <Text style={{ fontSize: 13, fontWeight: "600", color: Colors.black, maxWidth: "60%", textAlign: "right" }}>{value}</Text>
    </View>
  )
}

function Footer() {
  return (
    <View style={s.footer}>
      <Text style={s.footerText}>Mandir Seva Counter | v1.0.0</Text>
      <Text style={s.footerSub}>Powered by PlaceGo.online</Text>
    </View>
  )
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#FAFAFA" },

  header: {
    flexDirection: "row", alignItems: "center", justifyContent: "space-between",
    paddingHorizontal: 16, paddingTop: (StatusBar.currentHeight || 44) + 6, paddingBottom: 14,
  },
  headerTitle: { fontSize: 17, fontWeight: "800", color: Colors.white },

  stepBadge: { alignSelf: "flex-start", backgroundColor: "#FFF7ED", paddingHorizontal: 14, paddingVertical: 6, borderRadius: 20, marginBottom: 14, borderWidth: 1, borderColor: "#FFE0B2" },
  stepBadgeText: { fontSize: 12, fontWeight: "700", color: Colors.primary },

  formCard: { backgroundColor: Colors.white, borderRadius: 16, padding: 16 },
  formLabel: { fontSize: 13, fontWeight: "600", color: Colors.gray[600], marginBottom: 6, marginTop: 16 },
  formInput: { backgroundColor: "#FAFAFA", borderRadius: 10, paddingHorizontal: 16, paddingVertical: 14, fontSize: 15, color: Colors.black, borderWidth: 1, borderColor: Colors.gray[200] },

  bottomBar: { flexDirection: "row", paddingHorizontal: 16, paddingVertical: 12, gap: 10, backgroundColor: Colors.white, borderTopWidth: 1, borderTopColor: Colors.gray[100] },
  backBtn: { paddingVertical: 14, paddingHorizontal: 16, borderRadius: 12, borderWidth: 1.5, borderColor: Colors.gray[200], justifyContent: "center" },
  backBtnText: { fontSize: 14, fontWeight: "600", color: Colors.gray[600] },
  fwdBtn: { paddingVertical: 14, borderRadius: 12, alignItems: "center" },
  fwdBtnText: { fontSize: 14, fontWeight: "700", color: Colors.white },

  footer: { alignItems: "center", paddingVertical: 10, borderTopWidth: 1, borderTopColor: Colors.gray[100], backgroundColor: Colors.white },
  footerText: { fontSize: 12, fontWeight: "600", color: Colors.gray[500] },
  footerSub: { fontSize: 10, color: Colors.gray[300], marginTop: 2 },

  // Purpose grid
  purposeGrid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  purposeCard: {
    width: (width - 42 - 10) / 2, backgroundColor: Colors.white, borderRadius: 14, padding: 14,
    alignItems: "center", borderWidth: 2, borderColor: Colors.gray[200],
  },
  purposeCardActive: { borderColor: Colors.primary, backgroundColor: "#FFF7ED" },
  purposeEmoji: { fontSize: 26, marginBottom: 6 },
  purposeLabel: { fontSize: 12, fontWeight: "600", color: Colors.gray[600], textAlign: "center", lineHeight: 16 },
  purposeLabelActive: { color: Colors.primary, fontWeight: "700" },

  // Payment method cards
  payMethodCard: {
    flexDirection: "row", alignItems: "center", backgroundColor: Colors.white, borderRadius: 14,
    padding: 14, marginBottom: 10, borderWidth: 2, borderColor: Colors.gray[200], gap: 12,
  },
  payMethodActive: { borderColor: Colors.primary, backgroundColor: "#FFF7ED" },
  payMethodIcon: { width: 48, height: 48, borderRadius: 24, backgroundColor: Colors.gray[100], alignItems: "center", justifyContent: "center" },
  payMethodIconActive: { backgroundColor: "#FFF7ED" },
  payMethodLabel: { fontSize: 15, fontWeight: "600", color: Colors.black },
  payMethodSub: { fontSize: 11, color: Colors.gray[400], marginTop: 2 },

  // Denomination counting
  denomTitle: { fontSize: 15, fontWeight: "700", color: Colors.black, marginBottom: 8 },
  denomCard: { backgroundColor: Colors.white, borderRadius: 14, padding: 12, borderWidth: 1, borderColor: Colors.gray[100] },
  denomHeaderRow: { flexDirection: "row", paddingBottom: 8, borderBottomWidth: 1, borderBottomColor: Colors.gray[100] },
  denomTh: { fontSize: 11, fontWeight: "700", color: Colors.gray[400] },
  denomRow: { flexDirection: "row", alignItems: "center", paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: Colors.gray[50] },
  denomVal: { fontSize: 14, fontWeight: "600", color: Colors.black },
  denomStepperWrap: { flexDirection: "row", alignItems: "center", justifyContent: "center" },
  denomStepperBtn: { width: 30, height: 30, borderRadius: 8, backgroundColor: Colors.gray[100], alignItems: "center", justifyContent: "center" },
  denomStepperBtnText: { fontSize: 16, fontWeight: "700", color: Colors.black },
  denomStepperInput: { width: 40, textAlign: "center", fontSize: 14, fontWeight: "700", color: Colors.black, marginHorizontal: 4 },
  denomSubtotal: { fontSize: 13, fontWeight: "600", color: Colors.gray[600] },
  denomTotalRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingTop: 10, borderTopWidth: 1, borderTopColor: Colors.gray[200], marginTop: 4 },
  denomTotalLabel: { fontSize: 14, fontWeight: "700", color: Colors.black },
  denomTotalAmt: { fontSize: 16, fontWeight: "800", color: Colors.primary },

  grandTotalCard: { alignItems: "center", backgroundColor: "#FFF7ED", borderRadius: 14, paddingVertical: 18, marginTop: 16, borderWidth: 1, borderColor: "#FFE0B2" },
  grandTotalLabel: { fontSize: 13, color: Colors.gray[500] },
  grandTotalAmt: { fontSize: 28, fontWeight: "800", color: Colors.primary, marginTop: 4 },

  // Verify
  verifyAmtCard: { alignItems: "center", backgroundColor: "#FFF7ED", borderRadius: 14, paddingVertical: 18, marginBottom: 16 },
  verifyAmtLabel: { fontSize: 13, color: Colors.gray[500] },
  verifyAmtValue: { fontSize: 28, fontWeight: "800", color: Colors.primary, marginTop: 4 },
  verifyCard: { backgroundColor: Colors.white, borderRadius: 16, padding: 16, borderWidth: 1, borderColor: Colors.gray[100] },
  verifyDivider: { height: 1, backgroundColor: Colors.gray[100], marginVertical: 8 },

  // Receipt
  receiptCard: { backgroundColor: Colors.white, borderRadius: 14, padding: 20, borderWidth: 1, borderColor: Colors.gray[200] },
  receiptTemple: { fontSize: 16, fontWeight: "800", color: Colors.black },
  receiptTempleSub: { fontSize: 11, color: Colors.gray[500], marginTop: 2 },
  receiptDivider: { height: 1, backgroundColor: Colors.gray[200], marginVertical: 10 },
  receiptInfo: { fontSize: 13, color: Colors.gray[600], lineHeight: 20 },
  receiptTotalLabel: { fontSize: 14, fontWeight: "700", color: Colors.black },
  receiptTotalAmt: { fontSize: 16, fontWeight: "800", color: Colors.primary },
  successBadge: { backgroundColor: "#DEF7EC", paddingHorizontal: 10, paddingVertical: 3, borderRadius: 6 },
  successBadgeText: { fontSize: 12, fontWeight: "700", color: "#059669" },
  receiptFootNote: { fontSize: 10, color: Colors.primary, textAlign: "center", lineHeight: 16 },

  printBtn: { borderWidth: 1.5, borderColor: Colors.gray[200], borderRadius: 12, paddingVertical: 14, alignItems: "center", marginTop: 16, backgroundColor: Colors.white },
  printBtnText: { fontSize: 14, fontWeight: "600", color: Colors.black },
  newBtn: { paddingVertical: 14, borderRadius: 12, alignItems: "center", marginTop: 10 },
  newBtnText: { fontSize: 14, fontWeight: "700", color: Colors.white },
})
