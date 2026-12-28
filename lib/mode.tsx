import { createContext, useContext, useState, type ReactNode } from "react"

type Mode = "seva" | "erp"

const ModeContext = createContext<{ mode: Mode; setMode: (m: Mode) => void }>({
  mode: "seva",
  setMode: () => {},
})

export function ModeProvider({ children }: { children: ReactNode }) {
  const [mode, setMode] = useState<Mode>("seva")
  return <ModeContext.Provider value={{ mode, setMode }}>{children}</ModeContext.Provider>
}

export function useMode() {
  return useContext(ModeContext)
}
