import { Text as DefaultText, View as DefaultView, type TextProps as RNTextProps, type ViewProps as RNViewProps } from "react-native"
import { useColorScheme } from "./useColorScheme"
import Colors from "@/constants/Colors"

type ThemeProps = { lightColor?: string; darkColor?: string }

export type TextProps = ThemeProps & RNTextProps
export type ViewProps = ThemeProps & RNViewProps

export function useThemeColor(
  props: { light?: string; dark?: string },
  colorName: keyof typeof Colors.light & keyof typeof Colors.dark
) {
  const theme = useColorScheme()
  return props[theme] || Colors[theme][colorName]
}

export function Text({ style, lightColor, darkColor, ...rest }: TextProps) {
  const color = useThemeColor({ light: lightColor, dark: darkColor }, "text")
  return <DefaultText style={[{ color }, style]} {...rest} />
}

export function View({ style, lightColor, darkColor, ...rest }: ViewProps) {
  const backgroundColor = useThemeColor({ light: lightColor, dark: darkColor }, "background")
  return <DefaultView style={[{ backgroundColor }, style]} {...rest} />
}
