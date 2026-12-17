"use client"

import type React from "react"
import { createContext, startTransition, useCallback, useContext, useEffect, useState } from "react"
import { DARK_SCHEME_QUERY, MORE_CONTRAST_QUERY, REDUCED_MOTION_QUERY } from "@/lib/hooks/useMediaQuery"
import {
  FONT_SIZE_MAP,
  isAccentTone,
  isContrastMode,
  isDarkPreset,
  isFontFamily,
  isLightPreset,
  isThemeMode,
  resolveMetaThemeColor,
  THEME_STORAGE_KEYS,
  type AccentTone,
  type ContrastMode,
  type DarkPreset,
  type FontFamily,
  type FontSize,
  type LightPreset,
  type ResolvedThemeMode,
  type ThemeMode,
} from "@/lib/theme/constants"

export type {
  AccentTone,
  ContrastMode,
  DarkPreset,
  FontFamily,
  FontSize,
  LightPreset,
  ResolvedThemeMode,
  ThemeMode,
}

type ThemeContextType = {
  themeMode: ThemeMode
  resolvedTheme: ResolvedThemeMode
  contrast: ContrastMode
  fontFamily: FontFamily
  fontSize: FontSize
  reducedMotion: boolean
  lightPreset: LightPreset
  darkPreset: DarkPreset
  lightAccent: AccentTone
  darkAccent: AccentTone
  setThemeMode: (mode: ThemeMode) => void
  setContrast: (contrast: ContrastMode) => void
  setFontFamily: (font: FontFamily) => void
  setFontSize: (size: FontSize) => void
  setReducedMotion: (reduced: boolean) => void
  setLightPreset: (preset: LightPreset) => void
  setDarkPreset: (preset: DarkPreset) => void
  setLightAccent: (accent: AccentTone) => void
  setDarkAccent: (accent: AccentTone) => void
  resetTheme: () => void
}

const ThemeContext = createContext<ThemeContextType | undefined>(undefined)

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [initialized, setInitialized] = useState(false)
  const [themeMode, setThemeModeState] = useState<ThemeMode>("system")
  const [systemPrefersDark, setSystemPrefersDark] = useState(false)
  const [contrast, setContrastState] = useState<ContrastMode>("default")
  const [fontFamily, setFontFamilyState] = useState<FontFamily>("plex")
  const [fontSize, setFontSizeState] = useState<FontSize>("medium")
  const [reducedMotion, setReducedMotionState] = useState(false)
  const [lightPreset, setLightPresetState] = useState<LightPreset>("graphite")
  const [darkPreset, setDarkPresetState] = useState<DarkPreset>("graphite")
  const [lightAccent, setLightAccentState] = useState<AccentTone>("blue")
  const [darkAccent, setDarkAccentState] = useState<AccentTone>("blue")

  const setThemeMode = useCallback((mode: ThemeMode) => setThemeModeState(mode), [])
  const setContrast = useCallback((value: ContrastMode) => setContrastState(value), [])
  const setFontFamily = useCallback((value: FontFamily) => setFontFamilyState(value), [])
  const setFontSize = useCallback((size: FontSize) => setFontSizeState(size), [])
  const setReducedMotion = useCallback((value: boolean) => setReducedMotionState(value), [])
  const setLightPreset = useCallback((value: LightPreset) => setLightPresetState(value), [])
  const setDarkPreset = useCallback((value: DarkPreset) => setDarkPresetState(value), [])
  const setLightAccent = useCallback((value: AccentTone) => setLightAccentState(value), [])
  const setDarkAccent = useCallback((value: AccentTone) => setDarkAccentState(value), [])

  const resolvedTheme: ResolvedThemeMode = themeMode === "system"
    ? (systemPrefersDark ? "dark" : "light")
    : themeMode

  useEffect(() => {
    const colorScheme = window.matchMedia(DARK_SCHEME_QUERY)
    const syncSystemTheme = () => setSystemPrefersDark(colorScheme.matches)
    const storedThemeMode = localStorage.getItem(THEME_STORAGE_KEYS.colorMode)
    localStorage.removeItem(THEME_STORAGE_KEYS.legacyAccentColor)
    document.documentElement.style.removeProperty("--ring")

    const storedContrast = localStorage.getItem(THEME_STORAGE_KEYS.contrast)
    // Quien eligió Bricolage/Manrope pasa a Source Sans 3; Sofia pasa a IBM Plex Sans (base).
    const fontFamilyGuardada = localStorage.getItem(THEME_STORAGE_KEYS.fontFamily)
    const storedFontFamily =
      fontFamilyGuardada === "bricolage" || fontFamilyGuardada === "manrope"
        ? "source"
        : fontFamilyGuardada === "sofia"
          ? "plex"
          : fontFamilyGuardada
    const storedFontSize = localStorage.getItem(THEME_STORAGE_KEYS.fontSize)
    const storedReducedMotion = localStorage.getItem(THEME_STORAGE_KEYS.reducedMotion)
    const storedLightPreset = localStorage.getItem(THEME_STORAGE_KEYS.lightPreset)
    const storedDarkPreset = localStorage.getItem(THEME_STORAGE_KEYS.darkPreset)
    const storedLightAccent = localStorage.getItem(THEME_STORAGE_KEYS.lightAccent)
    const storedDarkAccent = localStorage.getItem(THEME_STORAGE_KEYS.darkAccent)
    const prefersReducedMotion = window.matchMedia(REDUCED_MOTION_QUERY).matches

    syncSystemTheme()
    colorScheme.addEventListener("change", syncSystemTheme)

    startTransition(() => {
      setThemeMode(isThemeMode(storedThemeMode) ? storedThemeMode : "system")
      // Sin elección guardada, sigue al "aumentar contraste" del sistema (como movimiento reducido).
      setContrast(isContrastMode(storedContrast) ? storedContrast : window.matchMedia(MORE_CONTRAST_QUERY).matches ? "strong" : "default")
      if (isFontFamily(storedFontFamily)) setFontFamily(storedFontFamily)
      if (storedFontSize === "small" || storedFontSize === "medium" || storedFontSize === "large") {
        setFontSize(storedFontSize)
      }
      setReducedMotion(
        storedReducedMotion !== null ? storedReducedMotion === "true" : prefersReducedMotion,
      )
      if (isLightPreset(storedLightPreset)) setLightPreset(storedLightPreset)
      if (isDarkPreset(storedDarkPreset)) setDarkPreset(storedDarkPreset)
      if (isAccentTone(storedLightAccent)) setLightAccent(storedLightAccent)
      if (isAccentTone(storedDarkAccent)) setDarkAccent(storedDarkAccent)
      setInitialized(true)
    })

    return () => colorScheme.removeEventListener("change", syncSystemTheme)
  }, [
    setContrast,
    setDarkAccent,
    setDarkPreset,
    setFontFamily,
    setFontSize,
    setLightAccent,
    setLightPreset,
    setReducedMotion,
    setThemeMode,
  ])

  useEffect(() => {
    if (!initialized) return
    document.documentElement.classList.toggle("dark", resolvedTheme === "dark")
    localStorage.setItem(THEME_STORAGE_KEYS.colorMode, themeMode)
    const themeColor = document.querySelector('meta[name="theme-color"]')
    themeColor?.setAttribute("content", resolveMetaThemeColor(resolvedTheme, lightPreset, darkPreset))
  }, [darkPreset, initialized, lightPreset, resolvedTheme, themeMode])

  useEffect(() => {
    if (!initialized) return
    document.documentElement.classList.toggle("contrast-strong", contrast === "strong")
    localStorage.setItem(THEME_STORAGE_KEYS.contrast, contrast)
  }, [contrast, initialized])

  useEffect(() => {
    if (!initialized) return
    if (fontFamily === "plex") {
      document.documentElement.removeAttribute("data-font")
    } else {
      document.documentElement.setAttribute("data-font", fontFamily)
    }
    localStorage.setItem(THEME_STORAGE_KEYS.fontFamily, fontFamily)
  }, [fontFamily, initialized])

  useEffect(() => {
    if (!initialized) return
    document.documentElement.style.setProperty("--font-base-size", FONT_SIZE_MAP[fontSize])
    localStorage.setItem(THEME_STORAGE_KEYS.fontSize, fontSize)
  }, [fontSize, initialized])

  useEffect(() => {
    if (!initialized) return
    document.documentElement.classList.toggle("reduce-motion", reducedMotion)
    localStorage.setItem(THEME_STORAGE_KEYS.reducedMotion, String(reducedMotion))
  }, [initialized, reducedMotion])

  useEffect(() => {
    if (!initialized) return
    if (lightPreset === "graphite") {
      document.documentElement.removeAttribute("data-light-preset")
    } else {
      document.documentElement.setAttribute("data-light-preset", lightPreset)
    }
    localStorage.setItem(THEME_STORAGE_KEYS.lightPreset, lightPreset)
  }, [initialized, lightPreset])

  useEffect(() => {
    if (!initialized) return
    if (darkPreset === "graphite") {
      document.documentElement.removeAttribute("data-dark-preset")
    } else {
      document.documentElement.setAttribute("data-dark-preset", darkPreset)
    }
    localStorage.setItem(THEME_STORAGE_KEYS.darkPreset, darkPreset)
  }, [darkPreset, initialized])

  useEffect(() => {
    if (!initialized) return
    if (lightAccent === "blue") {
      document.documentElement.removeAttribute("data-light-accent")
    } else {
      document.documentElement.setAttribute("data-light-accent", lightAccent)
    }
    localStorage.setItem(THEME_STORAGE_KEYS.lightAccent, lightAccent)
  }, [initialized, lightAccent])

  useEffect(() => {
    if (!initialized) return
    if (darkAccent === "blue") {
      document.documentElement.removeAttribute("data-dark-accent")
    } else {
      document.documentElement.setAttribute("data-dark-accent", darkAccent)
    }
    localStorage.setItem(THEME_STORAGE_KEYS.darkAccent, darkAccent)
  }, [darkAccent, initialized])

  const resetTheme = useCallback(() => {
    setThemeMode("system")
    setContrast("default")
    setFontFamily("plex")
    setFontSize("medium")
    setReducedMotion(false)
    setLightPreset("graphite")
    setDarkPreset("graphite")
    setLightAccent("blue")
    setDarkAccent("blue")
    Object.values(THEME_STORAGE_KEYS).forEach((key) => localStorage.removeItem(key))
  }, [
    setContrast,
    setDarkAccent,
    setDarkPreset,
    setFontFamily,
    setFontSize,
    setLightAccent,
    setLightPreset,
    setReducedMotion,
    setThemeMode,
  ])

  return (
    <ThemeContext.Provider
      value={{
        themeMode,
        resolvedTheme,
        contrast,
        fontFamily,
        fontSize,
        reducedMotion,
        lightPreset,
        darkPreset,
        lightAccent,
        darkAccent,
        setThemeMode,
        setContrast,
        setFontFamily,
        setFontSize,
        setReducedMotion,
        setLightPreset,
        setDarkPreset,
        setLightAccent,
        setDarkAccent,
        resetTheme,
      }}
    >
      {children}
    </ThemeContext.Provider>
  )
}

export function useTheme() {
  const context = useContext(ThemeContext)
  if (!context) throw new Error("useTheme must be used within a ThemeProvider")
  return context
}
