import { useState } from "react"
import {
  View, Text, TextInput, TouchableOpacity, StyleSheet, KeyboardAvoidingView,
  Platform, ActivityIndicator, ScrollView,
} from "react-native"
import { router } from "expo-router"
import { useAuth } from "@/lib/auth"
import { Colors } from "@/constants/Colors"
import { APP_NAME, APP_SUBTITLE } from "@/constants/config"
import Toast from "react-native-toast-message"

export default function LoginScreen() {
  const { login, isLoggedIn } = useAuth()
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [loading, setLoading] = useState(false)
  const [showPassword, setShowPassword] = useState(false)

  if (isLoggedIn) {
    router.replace("/(tabs)")
    return null
  }

  const handleLogin = async () => {
    if (!email.trim()) {
      Toast.show({ type: "error", text1: "ईमेल आवश्यक है" })
      return
    }
    if (!password) {
      Toast.show({ type: "error", text1: "पासवर्ड आवश्यक है" })
      return
    }
    setLoading(true)
    try {
      await login(email.trim(), password)
      router.replace("/(tabs)")
    } catch (err: any) {
      const status = err?.response?.status
      const msg = err?.response?.data?.message || err?.response?.data?.error || err?.message || "लॉगिन में त्रुटि हुई"
      if (status === 429) {
        Toast.show({ type: "error", text1: "बहुत अधिक प्रयास", text2: "कृपया कुछ देर बाद प्रयास करें" })
      } else if (status === 401 || status === 400) {
        Toast.show({ type: "error", text1: "लॉगिन विफल", text2: msg })
      } else {
        Toast.show({ type: "error", text1: "कनेक्शन त्रुटि", text2: "सर्वर से जुड़ नहीं पा रहे" })
      }
    } finally {
      setLoading(false)
    }
  }

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
    >
      <ScrollView
        contentContainerStyle={styles.scroll}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.header}>
          <View style={styles.logoCircle}>
            <Text style={styles.logoText}>🙏</Text>
          </View>
          <Text style={styles.title}>{APP_SUBTITLE}</Text>
          <Text style={styles.subtitle}>{APP_NAME}</Text>
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>लॉगिन करें</Text>

          <Text style={styles.label}>ईमेल</Text>
          <TextInput
            style={styles.input}
            placeholder="your@email.com"
            placeholderTextColor={Colors.gray[400]}
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="email"
            value={email}
            onChangeText={setEmail}
            editable={!loading}
          />

          <Text style={styles.label}>पासवर्ड</Text>
          <View style={styles.passwordRow}>
            <TextInput
              style={styles.passwordInput}
              placeholder="••••••••"
              placeholderTextColor={Colors.gray[400]}
              secureTextEntry={!showPassword}
              value={password}
              onChangeText={setPassword}
              onSubmitEditing={handleLogin}
              editable={!loading}
              autoComplete="password"
            />
            <TouchableOpacity
              style={styles.eyeButton}
              onPress={() => setShowPassword(!showPassword)}
              activeOpacity={0.6}
            >
              <Text style={styles.eyeText}>{showPassword ? "छुपाएं" : "दिखाएं"}</Text>
            </TouchableOpacity>
          </View>

          <TouchableOpacity
            style={[styles.button, loading && styles.buttonDisabled]}
            onPress={handleLogin}
            disabled={loading}
            activeOpacity={0.8}
          >
            {loading ? (
              <ActivityIndicator color={Colors.white} />
            ) : (
              <Text style={styles.buttonText}>लॉगिन</Text>
            )}
          </TouchableOpacity>
        </View>

        <Text style={styles.footer}>केवल अधिकृत प्रशासकों के लिए</Text>
      </ScrollView>
    </KeyboardAvoidingView>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  scroll: { flexGrow: 1, justifyContent: "center", padding: 24 },
  header: { alignItems: "center", marginBottom: 32 },
  logoCircle: {
    width: 80, height: 80, borderRadius: 40,
    backgroundColor: Colors.primary, alignItems: "center", justifyContent: "center",
    marginBottom: 16, shadowColor: Colors.primary, shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3, shadowRadius: 8, elevation: 8,
  },
  logoText: { fontSize: 36 },
  title: { fontSize: 20, fontWeight: "700", color: Colors.black },
  subtitle: { fontSize: 14, color: Colors.gray[500], marginTop: 4 },
  card: {
    backgroundColor: Colors.white, borderRadius: 16, padding: 24,
    shadowColor: "#000", shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08, shadowRadius: 12, elevation: 4,
  },
  cardTitle: { fontSize: 22, fontWeight: "700", color: Colors.black, marginBottom: 20, textAlign: "center" },
  label: { fontSize: 14, fontWeight: "600", color: Colors.gray[700], marginBottom: 6, marginTop: 12 },
  input: {
    borderWidth: 1.5, borderColor: Colors.gray[200], borderRadius: 12,
    paddingHorizontal: 16, paddingVertical: 14, fontSize: 16,
    backgroundColor: Colors.gray[50], color: Colors.black,
  },
  passwordRow: {
    flexDirection: "row", alignItems: "center",
    borderWidth: 1.5, borderColor: Colors.gray[200], borderRadius: 12,
    backgroundColor: Colors.gray[50],
  },
  passwordInput: {
    flex: 1, paddingHorizontal: 16, paddingVertical: 14,
    fontSize: 16, color: Colors.black,
  },
  eyeButton: { paddingHorizontal: 14, paddingVertical: 14 },
  eyeText: { fontSize: 13, fontWeight: "600", color: Colors.primary },
  button: {
    backgroundColor: Colors.primary, borderRadius: 12,
    paddingVertical: 16, alignItems: "center", marginTop: 24,
    shadowColor: Colors.primary, shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3, shadowRadius: 8, elevation: 4,
  },
  buttonDisabled: { opacity: 0.7 },
  buttonText: { color: Colors.white, fontSize: 18, fontWeight: "700" },
  footer: { textAlign: "center", color: Colors.gray[400], fontSize: 12, marginTop: 24 },
})
