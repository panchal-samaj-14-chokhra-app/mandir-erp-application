import { createContext, useContext, useEffect, useState, useCallback, type ReactNode } from "react"
import * as SecureStore from "expo-secure-store"
import axios from "axios"
import { API_BASE_URL } from "@/constants/config"

type User = {
  userId: string
  role: string
  email: string
  fullName?: string
  choklaId?: string
}

type AuthState = {
  user: User | null
  isLoading: boolean
  isLoggedIn: boolean
  login: (email: string, password: string) => Promise<void>
  logout: () => Promise<void>
}

const AuthContext = createContext<AuthState>({
  user: null,
  isLoading: true,
  isLoggedIn: false,
  login: async () => {},
  logout: async () => {},
})

async function clearTokens() {
  await SecureStore.deleteItemAsync("accessToken")
  await SecureStore.deleteItemAsync("refreshToken")
  await SecureStore.deleteItemAsync("userData")
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [isLoading, setIsLoading] = useState(true)

  const loadSession = useCallback(async () => {
    try {
      const token = await SecureStore.getItemAsync("accessToken")
      const userData = await SecureStore.getItemAsync("userData")
      if (token && userData) {
        const parsed = JSON.parse(userData) as User
        setUser(parsed)

        // Verify token is still valid
        try {
          const { data } = await axios.get(`${API_BASE_URL}/api/auth/me`, {
            headers: { Authorization: `Bearer ${token}` },
          })
          if (data.valid) {
            setUser((prev) => prev ? { ...prev, role: data.role } : prev)
          } else {
            await clearTokens()
            setUser(null)
          }
        } catch {
          // Token expired — try refresh
          const refreshToken = await SecureStore.getItemAsync("refreshToken")
          if (refreshToken) {
            try {
              const { data } = await axios.post(`${API_BASE_URL}/api/auth/refresh`, { refreshToken })
              await SecureStore.setItemAsync("accessToken", data.accessToken)
              await SecureStore.setItemAsync("refreshToken", data.refreshToken)
            } catch {
              await clearTokens()
              setUser(null)
            }
          } else {
            await clearTokens()
            setUser(null)
          }
        }
      }
    } catch {
      await clearTokens()
    } finally {
      setIsLoading(false)
    }
  }, [])

  useEffect(() => {
    loadSession()
  }, [loadSession])

  const login = useCallback(async (email: string, password: string) => {
    const { data } = await axios.post(`${API_BASE_URL}/api/auth/login`, { email, password })
    const userData: User = {
      userId: data.userId,
      role: data.role,
      email: data.email,
      choklaId: data.choklaId,
    }
    await SecureStore.setItemAsync("accessToken", data.accessToken)
    await SecureStore.setItemAsync("refreshToken", data.refreshToken)
    await SecureStore.setItemAsync("userData", JSON.stringify(userData))
    setUser(userData)
  }, [])

  const logout = useCallback(async () => {
    try {
      const refreshToken = await SecureStore.getItemAsync("refreshToken")
      if (refreshToken) {
        const token = await SecureStore.getItemAsync("accessToken")
        await axios.post(`${API_BASE_URL}/api/auth/logout`, { refreshToken }, {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        }).catch(() => {})
      }
    } finally {
      await clearTokens()
      setUser(null)
    }
  }, [])

  return (
    <AuthContext.Provider value={{ user, isLoading, isLoggedIn: !!user, login, logout }}>
      {children}
    </AuthContext.Provider>
  )
}

export const useAuth = () => useContext(AuthContext)
