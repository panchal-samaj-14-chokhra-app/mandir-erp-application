import { createContext, useContext, useEffect, useState, useCallback, type ReactNode } from "react"
import * as SecureStore from "expo-secure-store"
import axios from "axios"
import { API_BASE_URL } from "@/constants/config"

type User = {
  userId: string
  role: string
  email: string
  fullName?: string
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

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [isLoading, setIsLoading] = useState(true)

  const loadSession = useCallback(async () => {
    try {
      const token = await SecureStore.getItemAsync("accessToken")
      const userData = await SecureStore.getItemAsync("userData")
      if (token && userData) {
        setUser(JSON.parse(userData))
      }
    } catch {
      // corrupted storage — clear it
      await SecureStore.deleteItemAsync("accessToken")
      await SecureStore.deleteItemAsync("refreshToken")
      await SecureStore.deleteItemAsync("userData")
    } finally {
      setIsLoading(false)
    }
  }, [])

  useEffect(() => {
    loadSession()
  }, [loadSession])

  const login = useCallback(async (email: string, password: string) => {
    const { data } = await axios.post(`${API_BASE_URL}/auth/login`, { email, password })
    const userData: User = {
      userId: data.userId,
      role: data.role,
      email: data.email,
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
        await axios.post(`${API_BASE_URL}/auth/logout`, { refreshToken }).catch(() => {})
      }
    } finally {
      await SecureStore.deleteItemAsync("accessToken")
      await SecureStore.deleteItemAsync("refreshToken")
      await SecureStore.deleteItemAsync("userData")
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
