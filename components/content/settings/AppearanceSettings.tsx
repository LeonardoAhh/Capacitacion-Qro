"use client"

import { Monitor, Moon, Sun } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import { useTheme } from "@/components/theme-context"
import {
  ACCENT_LABELS,
  CONTRAST_LABELS,
  DARK_PRESET_LABELS,
  FONT_FAMILY_LABELS,
  isAccentTone,
  isContrastMode,
  isDarkPreset,
  isFontFamily,
  isLightPreset,
  LIGHT_PRESET_LABELS,
  THEME_MODE_LABELS,
  type AccentTone,
  type ContrastMode,
  type DarkPreset,
  type FontFamily,
  type FontSize,
  type LightPreset,
  type ThemeMode,
} from "@/lib/theme/constants"
import { cn } from "@/lib/utils"
import { SettingsGroup, SettingsRow } from "./SettingsPrimitives"
import { Pista } from "@/components/ui/tooltip"

export const FONT_SIZE_LABELS: Record<FontSize, string> = { small: "Pequeño", medium: "Normal", large: "Grande" }
const CONTROL = "w-full sm:w-52"

const THEME_MODES: { value: ThemeMode; icon: typeof Monitor }[] = [
  { value: "system", icon: Monitor },
  { value: "light", icon: Sun },
  { value: "dark", icon: Moon },
]

const CONTRAST_MODES: ContrastMode[] = ["default", "strong"]
const ACCENT_ORDER: AccentTone[] = ["blue", "violet", "amber", "graphite", "navidad"]

export const LIGHT_PRESET_SWATCH: Record<LightPreset, string> = {
  graphite: "swatch-light-graphite",
  slate: "swatch-light-slate",
}

export const DARK_PRESET_SWATCH: Record<DarkPreset, string> = {
  graphite: "swatch-dark-graphite",
  obsidian: "swatch-dark-obsidian",
}

export const LIGHT_ACCENT_SWATCH: Record<AccentTone, string> = {
  blue: "swatch-accent-light-blue",
  violet: "swatch-accent-light-violet",
  amber: "swatch-accent-light-amber",
  graphite: "swatch-accent-light-graphite",
  navidad: "swatch-accent-light-navidad",
}

export const DARK_ACCENT_SWATCH: Record<AccentTone, string> = {
  blue: "swatch-accent-dark-blue",
  violet: "swatch-accent-dark-violet",
  amber: "swatch-accent-dark-amber",
  graphite: "swatch-accent-dark-graphite",
  navidad: "swatch-accent-dark-navidad",
}

export function ThemeModeControl({
  value,
  onChange,
}: {
  value: ThemeMode
  onChange: (mode: ThemeMode) => void
}) {
  return (
    <div role="group" aria-label="Modo de tema" className="flex items-center gap-1.5">
      {THEME_MODES.map(({ value: mode, icon: Icon }) => {
        const selected = value === mode
        return (
          <Pista texto={THEME_MODE_LABELS[mode]} key={mode}>
            <Button
              type="button"
              variant="outline"
              size="icon-sm"
              aria-pressed={selected}
              aria-label={THEME_MODE_LABELS[mode]}
              onClick={() => onChange(mode)}
              className={cn(
                selected
                  ? "border-primary text-primary-text hover:text-primary-text"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              <Icon aria-hidden="true" className="size-4" />
            </Button>
          </Pista>
        )
      })}
    </div>
  )
}

export function AccentPicker({
  label,
  value,
  swatches,
  onChange,
}: {
  label: string
  value: AccentTone
  swatches: Record<AccentTone, string>
  onChange: (tone: AccentTone) => void
}) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap items-center gap-1.5 sm:justify-end">
      {ACCENT_ORDER.map(tone => {
        const selected = value === tone
        return (
          <Button
            key={tone}
            type="button"
            variant="outline"
            size="sm"
            aria-pressed={selected}
            onClick={() => onChange(tone)}
            className={cn(
              "gap-1.5 px-2.5",
              selected
                ? "border-primary text-primary-text hover:text-primary-text"
                : "font-normal text-foreground",
            )}
          >
            <span
              aria-hidden="true"
              className={cn("size-3.5 shrink-0 rounded-sm border border-border", swatches[tone])}
            />
            <span>{ACCENT_LABELS[tone]}</span>
          </Button>
        )
      })}
    </div>
  )
}

export function FontFamilySelect({
  id,
  value,
  onChange,
  className = CONTROL,
}: {
  id: string
  value: FontFamily
  onChange: (value: FontFamily) => void
  className?: string
}) {
  return (
    <Select value={value} onValueChange={next => { if (isFontFamily(next)) onChange(next) }}>
      <SelectTrigger id={id} className={className}><SelectValue /></SelectTrigger>
      <SelectContent>
        {Object.entries(FONT_FAMILY_LABELS).map(([key, label]) => (
          <SelectItem key={key} value={key}>{label}</SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

export function FontSizeSelect({
  id,
  value,
  onChange,
  className = CONTROL,
}: {
  id: string
  value: FontSize
  onChange: (value: FontSize) => void
  className?: string
}) {
  return (
    <Select value={value} onValueChange={next => { if (next in FONT_SIZE_LABELS) onChange(next as FontSize) }}>
      <SelectTrigger id={id} className={className}><SelectValue /></SelectTrigger>
      <SelectContent>
        {Object.entries(FONT_SIZE_LABELS).map(([key, label]) => (
          <SelectItem key={key} value={key}>{label}</SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

export function LightPresetSelect({
  id,
  value,
  onChange,
  className = CONTROL,
}: {
  id: string
  value: LightPreset
  onChange: (value: LightPreset) => void
  className?: string
}) {
  return (
    <Select value={value} onValueChange={next => { if (isLightPreset(next)) onChange(next) }}>
      <SelectTrigger id={id} className={className}><SelectValue /></SelectTrigger>
      <SelectContent>
        {(Object.entries(LIGHT_PRESET_LABELS) as [LightPreset, string][]).map(([key, label]) => (
          <SelectItem key={key} value={key}>
            <span className="flex items-center gap-2">
              <span aria-hidden="true" className={cn("size-3.5 shrink-0 rounded-sm border border-input/60", LIGHT_PRESET_SWATCH[key])} />
              <span>{label}</span>
            </span>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

export function DarkPresetSelect({
  id,
  value,
  onChange,
  className = CONTROL,
}: {
  id: string
  value: DarkPreset
  onChange: (value: DarkPreset) => void
  className?: string
}) {
  return (
    <Select value={value} onValueChange={next => { if (isDarkPreset(next)) onChange(next) }}>
      <SelectTrigger id={id} className={className}><SelectValue /></SelectTrigger>
      <SelectContent>
        {(Object.entries(DARK_PRESET_LABELS) as [DarkPreset, string][]).map(([key, label]) => (
          <SelectItem key={key} value={key}>
            <span className="flex items-center gap-2">
              <span aria-hidden="true" className={cn("size-3.5 shrink-0 rounded-sm border border-input/60", DARK_PRESET_SWATCH[key])} />
              <span>{label}</span>
            </span>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

export function AppearanceSettings() {
  const {
    themeMode,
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
  } = useTheme()

  return (
    <div className="space-y-8">
      <SettingsGroup title="General">
        <SettingsRow label="Tema">
          <ThemeModeControl value={themeMode} onChange={setThemeMode} />
        </SettingsRow>

        <SettingsRow label="Contraste" description="Más legible con reflejo.">
          <div role="group" aria-label="Nivel de contraste" className="flex items-center gap-1.5">
            {CONTRAST_MODES.map(mode => {
              const selected = contrast === mode
              return (
                <Button
                  key={mode}
                  type="button"
                  variant="outline"
                  size="sm"
                  aria-pressed={selected}
                  onClick={() => { if (isContrastMode(mode)) setContrast(mode) }}
                  className={cn(
                    "px-3",
                    selected
                      ? "border-primary text-primary-text hover:text-primary-text"
                      : "font-normal text-foreground",
                  )}
                >
                  {CONTRAST_LABELS[mode]}
                </Button>
              )
            })}
          </div>
        </SettingsRow>

        <SettingsRow label="Tipografía" description="Los impresos usan Inter." htmlFor="font-family">
          <FontFamilySelect id="font-family" value={fontFamily} onChange={setFontFamily} />
        </SettingsRow>

        <SettingsRow label="Tamaño del texto" htmlFor="font-size">
          <FontSizeSelect id="font-size" value={fontSize} onChange={setFontSize} />
        </SettingsRow>


        <SettingsRow label="Reducir animaciones" htmlFor="reduced-motion">
          <Switch id="reduced-motion" checked={reducedMotion} onCheckedChange={setReducedMotion} />
        </SettingsRow>
      </SettingsGroup>

      <SettingsGroup title="Tema claro">
        <SettingsRow label="Paleta" htmlFor="light-preset">
          <LightPresetSelect id="light-preset" value={lightPreset} onChange={setLightPreset} />
        </SettingsRow>
        <SettingsRow label="Color de acento">
          <AccentPicker
            label="Color de acento en tema claro"
            value={lightAccent}
            swatches={LIGHT_ACCENT_SWATCH}
            onChange={tone => { if (isAccentTone(tone)) setLightAccent(tone) }}
          />
        </SettingsRow>
      </SettingsGroup>

      <SettingsGroup title="Tema oscuro">
        <SettingsRow label="Paleta" htmlFor="dark-preset">
          <DarkPresetSelect id="dark-preset" value={darkPreset} onChange={setDarkPreset} />
        </SettingsRow>
        <SettingsRow label="Color de acento">
          <AccentPicker
            label="Color de acento en tema oscuro"
            value={darkAccent}
            swatches={DARK_ACCENT_SWATCH}
            onChange={tone => { if (isAccentTone(tone)) setDarkAccent(tone) }}
          />
        </SettingsRow>
      </SettingsGroup>


      <div>
        <Button type="button" variant="ghost" size="sm" onClick={resetTheme}>
          Volver a los valores iniciales
        </Button>
      </div>
    </div>
  )
}
