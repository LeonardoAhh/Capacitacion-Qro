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
  type FontSize,
  type LightPreset,
  type ThemeMode,
} from "@/lib/theme/constants"
import { cn } from "@/lib/utils"
import { SettingsGroup, SettingsRow } from "./SettingsPrimitives"
import { Pista } from "@/components/ui/tooltip"

const FONT_SIZES: Record<FontSize, string> = { small: "Pequeño", medium: "Normal", large: "Grande" }
const CONTROL = "w-full sm:w-44"

const THEME_MODES: { value: ThemeMode; icon: typeof Monitor }[] = [
  { value: "system", icon: Monitor },
  { value: "light", icon: Sun },
  { value: "dark", icon: Moon },
]

const CONTRAST_MODES: ContrastMode[] = ["default", "strong"]
const ACCENT_ORDER: AccentTone[] = ["blue", "violet", "amber", "graphite", "navidad"]

const LIGHT_PRESET_SWATCH: Record<LightPreset, string> = {
  graphite: "swatch-light-graphite",
  slate: "swatch-light-slate",
}

const DARK_PRESET_SWATCH: Record<DarkPreset, string> = {
  graphite: "swatch-dark-graphite",
  obsidian: "swatch-dark-obsidian",
}

const LIGHT_ACCENT_SWATCH: Record<AccentTone, string> = {
  blue: "swatch-accent-light-blue",
  violet: "swatch-accent-light-violet",
  amber: "swatch-accent-light-amber",
  graphite: "swatch-accent-light-graphite",
  navidad: "swatch-accent-light-navidad",
}

const DARK_ACCENT_SWATCH: Record<AccentTone, string> = {
  blue: "swatch-accent-dark-blue",
  violet: "swatch-accent-dark-violet",
  amber: "swatch-accent-dark-amber",
  graphite: "swatch-accent-dark-graphite",
  navidad: "swatch-accent-dark-navidad",
}

function AccentPicker({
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
    <div role="group" aria-label={label} className="flex flex-wrap items-center gap-1.5">
      {ACCENT_ORDER.map(tone => {
        const selected = value === tone
        return (
          <Pista texto={ACCENT_LABELS[tone]} key={tone}><Button
           
            type="button"
            variant="outline"
            size="sm"
            aria-pressed={selected}
            aria-label={ACCENT_LABELS[tone]}
            onClick={() => onChange(tone)}
            className={cn(
              "relative touch-target w-(--control-height-sm) px-0",
              selected && "border-primary bg-muted",
            )}
          >
            <span
              aria-hidden="true"
              className={cn("size-4 rounded-sm border border-border", swatches[tone])}
            />
          </Button></Pista>
        )
      })}
    </div>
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
          <div role="group" aria-label="Modo de tema" className="flex items-center gap-1.5">
            {THEME_MODES.map(({ value, icon: Icon }) => {
              const selected = themeMode === value
              return (
                <Pista texto={THEME_MODE_LABELS[value]} key={value}><Button
                 
                  type="button"
                  variant="outline"
                  size="sm"
                  aria-pressed={selected}
                  aria-label={THEME_MODE_LABELS[value]}
                  onClick={() => setThemeMode(value)}
                  className={cn(
                    "relative touch-target w-(--control-height-sm) px-0",
                    selected
                      ? "border-primary text-primary-text hover:text-primary-text"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  <Icon aria-hidden="true" className="size-4" />
                </Button></Pista>
              )
            })}
          </div>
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
                    "relative touch-target px-3",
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
          <Select value={fontFamily} onValueChange={value => { if (isFontFamily(value)) setFontFamily(value) }}>
            <SelectTrigger id="font-family" className={CONTROL}><SelectValue /></SelectTrigger>
            <SelectContent>
              {Object.entries(FONT_FAMILY_LABELS).map(([value, label]) => (
                <SelectItem key={value} value={value}>{label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </SettingsRow>

        <SettingsRow label="Tamaño del texto" htmlFor="font-size">
          <Select value={fontSize} onValueChange={value => { if (value in FONT_SIZES) setFontSize(value as FontSize) }}>
            <SelectTrigger id="font-size" className={CONTROL}><SelectValue /></SelectTrigger>
            <SelectContent>
              {Object.entries(FONT_SIZES).map(([value, label]) => (
                <SelectItem key={value} value={value}>{label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </SettingsRow>


        <SettingsRow label="Reducir animaciones" htmlFor="reduced-motion">
          <Switch id="reduced-motion" checked={reducedMotion} onCheckedChange={setReducedMotion} />
        </SettingsRow>
      </SettingsGroup>

      <SettingsGroup title="Tema claro">
        <SettingsRow label="Paleta" htmlFor="light-preset">
          <Select value={lightPreset} onValueChange={value => { if (isLightPreset(value)) setLightPreset(value) }}>
            <SelectTrigger id="light-preset" className={CONTROL}><SelectValue /></SelectTrigger>
            <SelectContent>
              {(Object.entries(LIGHT_PRESET_LABELS) as [LightPreset, string][]).map(([value, label]) => (
                <SelectItem key={value} value={value}>
                  <span className="flex items-center gap-2">
                    <span aria-hidden="true" className={cn("size-3.5 shrink-0 rounded-sm border border-input/60", LIGHT_PRESET_SWATCH[value])} />
                    <span>{label}</span>
                  </span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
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
          <Select value={darkPreset} onValueChange={value => { if (isDarkPreset(value)) setDarkPreset(value) }}>
            <SelectTrigger id="dark-preset" className={CONTROL}><SelectValue /></SelectTrigger>
            <SelectContent>
              {(Object.entries(DARK_PRESET_LABELS) as [DarkPreset, string][]).map(([value, label]) => (
                <SelectItem key={value} value={value}>
                  <span className="flex items-center gap-2">
                    <span aria-hidden="true" className={cn("size-3.5 shrink-0 rounded-sm border border-input/60", DARK_PRESET_SWATCH[value])} />
                    <span>{label}</span>
                  </span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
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
