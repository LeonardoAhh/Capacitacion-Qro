/**
 * Single source of truth for theme tokens shared by:
 * - app/layout.tsx (pre-hydration display settings and status-bar color)
 * - components/theme-context.tsx (client-side display preferences)
 *
 * This module must stay framework-free (no "use client", no React) so it can
 * be imported from both server and client code.
 */

export type FontSize = "small" | "medium" | "large"
/** auto: compacta solo en escritorio con poca altura (globals.css, variante `dense`). */
export type ContrastMode = "default" | "strong"
export type FontFamily = "plex" | "source" | "system"
export type LightPreset = "graphite" | "slate"
export type DarkPreset = "graphite" | "obsidian"
export type AccentTone = "blue" | "violet" | "amber" | "graphite" | "navidad"

export function isContrastMode(value: string | null): value is ContrastMode {
  return value === "default" || value === "strong"
}

export function isFontFamily(value: string | null): value is FontFamily {
  return value === "plex" || value === "source" || value === "system"
}

export function isLightPreset(value: string | null): value is LightPreset {
  return value === "graphite" || value === "slate"
}

export function isDarkPreset(value: string | null): value is DarkPreset {
  return value === "graphite" || value === "obsidian"
}

export function isAccentTone(value: string | null): value is AccentTone {
  return value === "blue" || value === "violet" || value === "amber" || value === "graphite" || value === "navidad"
}

export type ResolvedThemeMode = "light" | "dark"
export type ThemeMode = ResolvedThemeMode | "system"

export const THEME_MODE_LABELS: Record<ThemeMode, string> = {
  system: "Sistema",
  light: "Claro",
  dark: "Oscuro",
}

export const CONTRAST_LABELS: Record<ContrastMode, string> = {
  default: "Normal",
  strong: "Alto",
}

export const FONT_FAMILY_LABELS: Record<FontFamily, string> = {
  plex: "IBM Plex Sans",
  source: "Source Sans 3",
  system: "Sistema",
}

// La clave "graphite" se conserva (preferencias guardadas); su paleta ahora es Planta.
export const LIGHT_PRESET_LABELS: Record<LightPreset, string> = {
  graphite: "Planta",
  slate: "Pizarra fría",
}

export const DARK_PRESET_LABELS: Record<DarkPreset, string> = {
  graphite: "Planta",
  obsidian: "Negro profundo",
}

export const ACCENT_LABELS: Record<AccentTone, string> = {
  // "blue" es el acento predeterminado: el navy de la marca.
  blue: "Navy",
  violet: "Violeta",
  amber: "Ámbar",
  graphite: "Grafito",
  // Rojo arándano; además enciende los adornos navideños (nieve, guirnalda, gorro de la rana).
  navidad: "Navidad",
}

export function isThemeMode(value: string | null): value is ThemeMode {
  return value === "light" || value === "dark" || value === "system"
}

export const FONT_SIZE_MAP: Record<FontSize, string> = {
  // En % y no en px: se suma al tamaño de letra del navegador en vez de reemplazarlo. Con el de
  // fábrica (16px) quedan 14 / 16 / 18px y body-md en ≈13 / 15 / 17px (body-sm no baja de 13px).
  small: "87.5%",
  medium: "100%",
  large: "112.5%",
}

// localStorage persistence keys. Written/read by both the bootstrap script
// (before hydration) and ThemeProvider effects: change together via this map.
export const THEME_STORAGE_KEYS = {
  colorMode: "theme",
  legacyAccentColor: "accentColor",
  fontSize: "fontSize",
  fontFamily: "fontFamily",
  contrast: "contrastMode",
  // Ya no hay ajuste de densidad (siempre automática): el arranque borra lo guardado.
  density: "densityMode",
  legacyDensity: "density",
  reducedMotion: "reducedMotion",
  lightPreset: "lightPreset",
  darkPreset: "darkPreset",
  lightAccent: "lightAccent",
  darkAccent: "darkAccent",
} as const

// Color de la barra de estado / navegador por preset: igual a --background para
// que la barra y el header se vean como una sola superficie.
export const LIGHT_PRESET_THEME_COLORS: Record<LightPreset, string> = {
  graphite: "#f6f8f9",
  slate: "#f1f4f8",
}

export const DARK_PRESET_THEME_COLORS: Record<DarkPreset, string> = {
  graphite: "#131314",
  obsidian: "#0a0a0a",
}

export const APP_THEME_COLORS: Record<ResolvedThemeMode, string> = {
  light: LIGHT_PRESET_THEME_COLORS.graphite,
  dark: DARK_PRESET_THEME_COLORS.graphite,
}

export function resolveMetaThemeColor(
  mode: ResolvedThemeMode,
  lightPreset: LightPreset,
  darkPreset: DarkPreset,
): string {
  return mode === "dark"
    ? DARK_PRESET_THEME_COLORS[darkPreset]
    : LIGHT_PRESET_THEME_COLORS[lightPreset]
}

/**
 * Inline script injected into <head> so persisted theme preferences apply
 * synchronously before React hydrates (prevents FOUC). Keep the logic here
 * in sync with the effects in ThemeProvider: both read the same constants,
 * so token changes propagate automatically.
 */
export function buildThemeBootstrapScript(): string {
  const fontSizes = JSON.stringify(FONT_SIZE_MAP)
  const lightColors = JSON.stringify(LIGHT_PRESET_THEME_COLORS)
  const darkColors = JSON.stringify(DARK_PRESET_THEME_COLORS)
  const k = JSON.stringify(THEME_STORAGE_KEYS)

  return `(function(){try{
  var d=document.documentElement;
  var fs=${fontSizes};
  var lc=${lightColors};
  var dc2=${darkColors};
  var k=${k};
  var p=localStorage.getItem(k.colorMode);
  if(p!=="light"&&p!=="dark"&&p!=="system")p="system";
  var t=p==="dark"?"dark":p==="light"?"light":window.matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light";
  d.classList.toggle("dark",t==="dark");
  var lp=localStorage.getItem(k.lightPreset);
  if(!lp||!lc[lp])lp="graphite";
  if(lp!=="graphite")d.setAttribute("data-light-preset",lp);
  var dp=localStorage.getItem(k.darkPreset);
  if(!dp||!dc2[dp])dp="graphite";
  if(dp!=="graphite")d.setAttribute("data-dark-preset",dp);
  var la=localStorage.getItem(k.lightAccent);
  if(la&&la!=="blue")d.setAttribute("data-light-accent",la);
  var da=localStorage.getItem(k.darkAccent);
  if(da&&da!=="blue")d.setAttribute("data-dark-accent",da);
  var m=document.querySelector('meta[name="theme-color"]');
  if(m)m.setAttribute("content",t==="dark"?dc2[dp]:lc[lp]);
  localStorage.removeItem(k.legacyAccentColor);
  d.style.removeProperty("--ring");
  var c=localStorage.getItem(k.contrast);
  if(c==="strong"||(c===null&&window.matchMedia("(prefers-contrast: more)").matches))d.classList.add("contrast-strong");
  var ff=localStorage.getItem(k.fontFamily);
  if(ff==="bricolage"||ff==="manrope")ff="source";else if(ff==="sofia")ff="plex";if(ff==="source"||ff==="system")d.setAttribute("data-font",ff);
  var f=localStorage.getItem(k.fontSize);
  if(f&&fs[f])d.style.setProperty("--font-base-size",fs[f]);
  localStorage.removeItem(k.density);localStorage.removeItem(k.legacyDensity);
  if(localStorage.getItem(k.reducedMotion)==="true")d.classList.add("reduce-motion");
  localStorage.setItem(k.colorMode,p);
}catch(e){}})();`
}
