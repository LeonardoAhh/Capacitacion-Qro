"use client"

import { useEffect, useRef, useState, type FormEvent } from "react"
import { motion } from "framer-motion"
import {
  ArrowRight,
  BadgeCheck,
  Eye,
  EyeOff,
  KeyRound,
  Palette,
  ShieldCheck,
  Smile,
  UserRound,
} from "lucide-react"
import { useAppReducedMotion } from "@/components/app-transition"
import { FrogMascotLazy } from "@/components/ui/ai-agent-mascot-lazy"
import { InlineError } from "@/components/ui/alert"
import { UserAvatar } from "@/components/ui/avatar"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Field } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { ModalViews } from "@/components/ui/modal-views"
import { ModalFooter, ModalHeader, ResponsiveShell } from "@/components/ui/responsive-shell"
import { useTheme } from "@/components/theme-context"
import {
  AccentPicker,
  DARK_ACCENT_SWATCH,
  DarkPresetSelect,
  FontFamilySelect,
  FontSizeSelect,
  LIGHT_ACCENT_SWATCH,
  LightPresetSelect,
  ThemeModeControl,
} from "@/components/content/settings/AppearanceSettings"
import { AvatarPicker } from "@/components/content/settings/AvatarPicker"
import { SettingsRow } from "@/components/content/settings/SettingsPrimitives"
import { useAjustesAbierto } from "@/lib/ajustes"
import {
  abrirConfiguracionCuenta,
  cerrarConfiguracionCuenta,
  useConfiguracionCuentaAbierta,
} from "@/lib/cuenta-setup"
import { useAlCambiar } from "@/lib/hooks/useAlCambiar"
import { useChangelog } from "@/lib/hooks/useChangelog"
import { useProfile } from "@/lib/hooks/useProfile"
import { useRole } from "@/lib/hooks/useRole"
import { useUser } from "@/lib/hooks/useUser"
import { MOTION, SPRINGS } from "@/lib/motion"
import { notify } from "@/lib/notify"
import { supabase } from "@/lib/supabase/client"
import {
  ACCENT_LABELS,
  FONT_FAMILY_LABELS,
  isAccentTone,
  THEME_MODE_LABELS,
} from "@/lib/theme/constants"
import { cn } from "@/lib/utils"
import { profileSchema } from "@/lib/validations/profile"

// 0: bienvenida con contexto, 1..4: pasos configurables, 5: cierre animado.
type Paso = 0 | 1 | 2 | 3 | 4 | 5

const TITULO_PASO: Record<Paso, string> = {
  0: "Prepara tu cuenta",
  1: "Tu perfil",
  2: "Tu avatar",
  3: "Protege tu cuenta",
  4: "Tu apariencia",
  5: "Tu cuenta está lista",
}

const PASOS_GUIA = [
  {
    paso: 1 as const,
    icon: UserRound,
    etiqueta: "Perfil",
    resumen: "Define cómo aparecerá tu nombre ante el equipo.",
  },
  {
    paso: 2 as const,
    icon: Smile,
    etiqueta: "Avatar",
    resumen: "Sube una foto o elige un avatar de la galería.",
  },
  {
    paso: 3 as const,
    icon: KeyRound,
    etiqueta: "Contraseña",
    resumen: "Actualiza tu clave para cuidar tu cuenta y tu trabajo.",
  },
  {
    paso: 4 as const,
    icon: Palette,
    etiqueta: "Apariencia",
    resumen: "Escoge tema, color y letra cómodos para tu pantalla.",
  },
] as const

// Confeti discreto en los tonos de la paleta para el cierre (mismo patrón que NovedadCierre).
const BURST_PARTICLES = Array.from({ length: 14 }, (_, idx) => {
  const angle = (-160 + (140 / 13) * idx) * (Math.PI / 180)
  const dist = idx % 2 === 0 ? 54 : 36
  return {
    dx: Math.round(Math.cos(angle) * dist),
    dy: Math.round(Math.sin(angle) * dist),
    rot: idx % 2 === 0 ? 150 : -135,
    color: idx % 3 === 0 ? "bg-success" : "bg-primary",
  }
})

const profileFieldsSchema = profileSchema.pick({
  firstName: true,
  lastName: true,
  displayName: true,
})

interface FieldErrors {
  firstName?: string
  lastName?: string
  displayName?: string
}

function traducirErrorContrasena(message: string): string {
  const lower = message.toLowerCase()
  if (lower.includes("same") || lower.includes("different")) {
    return "Escribe una contraseña distinta a la que ya usas."
  }
  if (lower.includes("weak") || lower.includes("short") || lower.includes("least")) {
    return "Usa una contraseña más segura de al menos 8 caracteres."
  }
  return "No se pudo actualizar tu contraseña. Inténtalo de nuevo."
}

/** Riel de pasos con indicador deslizante (layoutId + SPRINGS.chip, igual que NovedadConversada). */
function RielPasos({
  pasoActual,
  completados,
  bloquearApariencia,
  onElegir,
  reduced,
}: {
  pasoActual: 1 | 2 | 3 | 4
  completados: ReadonlySet<number>
  bloquearApariencia: boolean
  onElegir: (paso: 1 | 2 | 3 | 4) => void
  reduced: boolean
}) {
  return (
    <nav aria-label="Pasos de configuración" className="border-b border-border bg-background px-(--card-padding) py-2">
      <ol className="grid grid-cols-4 gap-1.5">
        {PASOS_GUIA.map(({ paso, icon: Icon, etiqueta }) => {
          const actual = paso === pasoActual
          const hecho = completados.has(paso) && !actual
          const bloqueado = bloquearApariencia && paso > 3
          return (
            <li key={paso}>
              <button
                type="button"
                aria-current={actual ? "step" : undefined}
                disabled={bloqueado}
                onClick={() => onElegir(paso)}
                className={cn(
                  "relative flex min-h-11 w-full items-center justify-center gap-1.5 rounded-md px-2 text-body-sm transition-colors duration-(--motion-fast-duration) disabled:cursor-not-allowed disabled:opacity-45 md:min-h-9",
                  actual
                    ? "font-medium text-primary-text"
                    : "text-muted-foreground hover:bg-row-hover hover:text-foreground",
                )}
              >
                {actual && (
                  <motion.span
                    layoutId="cuenta-setup-paso-activo"
                    aria-hidden="true"
                    className="ui-seleccion absolute inset-0 rounded-md"
                    transition={reduced ? { duration: 0 } : SPRINGS.chip}
                  />
                )}
                <span className="relative flex items-center gap-1.5 truncate">
                  {hecho ? (
                    <BadgeCheck className="size-3.5 shrink-0 text-success" aria-hidden="true" />
                  ) : (
                    <Icon className="size-3.5 shrink-0" aria-hidden="true" />
                  )}
                  <span className="hidden truncate sm:inline">{etiqueta}</span>
                  <span className="sm:hidden">{paso}</span>
                </span>
              </button>
            </li>
          )
        })}
      </ol>
    </nav>
  )
}

/**
 * Recorrido guiado de configuración de cuenta:
 * Bienvenida con contexto, perfil, avatar, contraseña, apariencia y cierre animado.
 * Se abre una sola vez por cuenta (excepto Evaluador) y puede repetirse desde Ajustes > Perfil.
 */
export function AccountSetupDialog() {
  const reduced = useAppReducedMotion()
  const { user } = useUser()
  const { isEvaluador } = useRole()
  const { profile, loading, updateProfile, uploadAvatar, updateThemePreferences } = useProfile(user?.id)
  const abierto = useConfiguracionCuentaAbierta()
  const ajustesAbierto = useAjustesAbierto()
  const { abierto: changelogAbierto } = useChangelog()

  const {
    themeMode,
    resolvedTheme,
    fontFamily,
    fontSize,
    lightPreset,
    darkPreset,
    lightAccent,
    darkAccent,
    setThemeMode,
    setFontFamily,
    setFontSize,
    setLightPreset,
    setDarkPreset,
    setLightAccent,
    setDarkAccent,
    resetTheme,
  } = useTheme()

  const [step, setStep] = useState<Paso>(0)
  const [direction, setDirection] = useState(1)
  const [completados, setCompletados] = useState<Set<number>>(() => new Set())

  // Paso 1: perfil
  const [firstName, setFirstName] = useState("")
  const [lastName, setLastName] = useState("")
  const [displayName, setDisplayName] = useState("")
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({})

  // Paso 3: contraseña
  const [newPassword, setNewPassword] = useState("")
  const [confirmPassword, setConfirmPassword] = useState("")
  const [showPassword, setShowPassword] = useState(false)
  const [showConfirm, setShowConfirm] = useState(false)
  const [passwordSaved, setPasswordSaved] = useState(false)

  const [saveError, setSaveError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const autoOpenedForUser = useRef<string | null>(null)

  // Abre automáticamente hasta que complete la guía y el cambio obligatorio de contraseña.
  useEffect(() => {
    if (isEvaluador || loading || !user || !profile) return
    if (profile.themePreferences.cuentaConfigurada && profile.themePreferences.contrasenaActualizada) return
    if (abierto || ajustesAbierto || changelogAbierto) return
    if (autoOpenedForUser.current === user.id) return
    autoOpenedForUser.current = user.id
    abrirConfiguracionCuenta()
  }, [abierto, ajustesAbierto, changelogAbierto, isEvaluador, loading, profile, user])

  // Al abrir el modal, reinicia estado y sincroniza datos reales del perfil sin parpadeo.
  useAlCambiar(abierto, abre => {
    if (!abre || !profile) return
    const isDefaultPlaceholder = profile.firstName === "User" && !profile.lastName.trim()
    setStep(0)
    setDirection(1)
    setCompletados(profile.themePreferences.contrasenaActualizada ? new Set([3]) : new Set())
    setFirstName(isDefaultPlaceholder ? "" : profile.firstName)
    setLastName(profile.lastName)
    setDisplayName(profile.displayName)
    setFieldErrors({})
    setNewPassword("")
    setConfirmPassword("")
    setShowPassword(false)
    setShowConfirm(false)
    setPasswordSaved(Boolean(profile.themePreferences.contrasenaActualizada))
    setSaveError(null)
  })

  if (isEvaluador || !profile) return null

  const contrasenaYaLista = Boolean(profile.themePreferences.contrasenaActualizada) || passwordSaved
  const esObligatorio = !contrasenaYaLista

  const marcarCompletado = (paso: number) => {
    setCompletados(prev => {
      const next = new Set(prev)
      next.add(paso)
      return next
    })
  }

  const marcarConfigurada = async () => {
    if (profile.themePreferences.cuentaConfigurada) return
    await updateThemePreferences({ cuentaConfigurada: true })
  }

  const cerrar = () => {
    if (esObligatorio) return
    setNewPassword("")
    setConfirmPassword("")
    cerrarConfiguracionCuenta()
    void marcarConfigurada()
  }

  const goTo = (next: Paso) => {
    if (esObligatorio && next > 3) return
    setSaveError(null)
    setDirection(next > step ? 1 : -1)
    setStep(next)
  }

  const handleSaveProfileStep = async (event?: FormEvent) => {
    event?.preventDefault()
    const trimmed = {
      firstName: firstName.trim(),
      lastName: lastName.trim(),
      displayName: displayName.trim(),
    }
    const parsed = profileFieldsSchema.safeParse(trimmed)
    if (!parsed.success) {
      const nextErrors: FieldErrors = {}
      for (const issue of parsed.error.issues) {
        const key = issue.path[0]
        if (key === "firstName" || key === "lastName" || key === "displayName") {
          nextErrors[key] = issue.message
        }
      }
      setFieldErrors(nextErrors)
      return
    }

    setFieldErrors({})
    setSaveError(null)

    const changed =
      trimmed.firstName !== profile.firstName ||
      trimmed.lastName !== profile.lastName ||
      trimmed.displayName !== profile.displayName

    if (changed) {
      setSaving(true)
      const result = await updateProfile(trimmed, { silent: true })
      setSaving(false)
      if (!result.success) {
        setSaveError(result.error || "No se pudo guardar tu perfil. Inténtalo de nuevo.")
        return
      }
    }

    marcarCompletado(1)
    goTo(2)
  }

  // Reglas claras para la contraseña nueva.
  const hasMinLength = newPassword.length >= 8
  const hasLetterAndNumber = /[a-zA-Z]/.test(newPassword) && /\d/.test(newPassword)
  const passwordsMatch = newPassword.length > 0 && newPassword === confirmPassword
  const hasTypedPassword = newPassword.length > 0 || confirmPassword.length > 0
  const passwordReady = hasMinLength && hasLetterAndNumber && passwordsMatch

  const handlePasswordStep = async (event?: FormEvent) => {
    event?.preventDefault()
    // Si ya cambió su contraseña anteriormente (reapertura desde Ajustes) y no escribió nada, puede seguir.
    if (!esObligatorio && !hasTypedPassword) {
      goTo(4)
      return
    }
    if (!hasMinLength) {
      setSaveError("Tu nueva contraseña debe tener al menos 8 caracteres.")
      return
    }
    if (!hasLetterAndNumber) {
      setSaveError("Combina al menos una letra y un número para mayor seguridad.")
      return
    }
    if (!passwordsMatch) {
      setSaveError("Las dos contraseñas no coinciden. Revísalas antes de continuar.")
      return
    }

    setSaving(true)
    setSaveError(null)
    const { error } = await supabase.auth.updateUser({ password: newPassword })

    if (error) {
      setSaving(false)
      setSaveError(traducirErrorContrasena(error.message))
      return
    }

    await updateThemePreferences({ contrasenaActualizada: true })
    setSaving(false)
    setNewPassword("")
    setConfirmPassword("")
    setPasswordSaved(true)
    marcarCompletado(3)
    notify.success("Contraseña actualizada")
    setSaveError(null)
    setDirection(1)
    setStep(4)
  }

  const handleGoToFinish = async () => {
    setSaving(true)
    marcarCompletado(4)
    await marcarConfigurada()
    setSaving(false)
    goTo(5)
  }

  const handleCloseAfterFinish = () => {
    cerrarConfiguracionCuenta()
  }

  const handleSelectAvatarUrl = async (url: string) => {
    const result = await updateProfile({ avatar: url }, { silent: true })
    if (result.success) marcarCompletado(2)
    return result
  }

  const handleUploadAvatarFile = async (file: File) => {
    const result = await uploadAvatar(file)
    if (result.success) marcarCompletado(2)
    return result
  }

  const previewDisplayName = displayName.trim() || profile.displayName || "Tu nombre visible"
  const previewFullName = `${firstName.trim()} ${lastName.trim()}`.trim()
  const greetingName = firstName.trim() || (profile.firstName !== "User" ? profile.firstName : "")
  const initials =
    `${(firstName.trim() || profile.firstName)[0] ?? ""}${(lastName.trim() || profile.lastName)[0] ?? ""}`
      .toUpperCase() || "?"

  const isDark = resolvedTheme === "dark"
  const activeAccent = isDark ? darkAccent : lightAccent
  const stepHeader = step >= 1 && step <= 4 ? { current: step, total: 4 } : undefined
  const delay = (seconds: number) => (reduced ? 0 : seconds)

  return (
    <ResponsiveShell
      open={abierto}
      onClose={step === 5 ? handleCloseAfterFinish : cerrar}
      size="lg"
      cerrarAlTocarFuera={false}
      bloqueado={esObligatorio}
      title={TITULO_PASO[step]}
      description="Guía para configurar perfil, avatar, contraseña y apariencia."
    >
      <ModalHeader
        title={TITULO_PASO[step]}
        step={stepHeader}
        onClose={esObligatorio ? undefined : step === 5 ? handleCloseAfterFinish : cerrar}
      />

      {step >= 1 && step <= 4 && (
        <RielPasos
          pasoActual={step as 1 | 2 | 3 | 4}
          completados={completados}
          bloquearApariencia={esObligatorio}
          onElegir={target => goTo(target)}
          reduced={reduced}
        />
      )}

      <ModalViews
        view={`paso-${step}`}
        direction={direction}
        focusOnEnter={step !== 1 && step !== 3}
        onEnter={() => {
          if (step === 1) document.getElementById("setup-first-name")?.focus()
          if (step === 3) document.getElementById("setup-new-password")?.focus()
        }}
      >
        {/* Paso 0: Bienvenida y contexto con Darío */}
        {step === 0 && (
          <div className="space-y-6 dense:space-y-4">
            <div className="flex flex-col items-start gap-4 rounded-md border border-border bg-background p-4 sm:flex-row sm:items-center">
              <motion.div
                initial={reduced ? false : { scale: 0.85, y: 6, opacity: 0 }}
                animate={{ scale: 1, y: 0, opacity: 1 }}
                transition={reduced ? { duration: 0 } : SPRINGS.sheet}
                className="shrink-0"
              >
                <FrogMascotLazy tamano="mediana" state="idle" showTag={false} followPointer />
              </motion.div>
              <motion.div
                initial={reduced ? false : { opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: MOTION.layout, delay: delay(0.08), ease: MOTION.easeOut }}
                className="min-w-0 flex-1 space-y-1.5"
              >
                <h3 className="text-heading-md text-foreground">
                  {greetingName ? `Hola, ${greetingName}` : "Te damos la bienvenida"}
                </h3>
                <p className="text-body-md text-muted-foreground">
                  En menos de un minuto dejamos tu cuenta lista: cómo te verá el equipo, tu contraseña personal y el
                  aspecto que te resulte más cómodo para trabajar.
                </p>
              </motion.div>
            </div>

            <ol className="grid gap-2.5 sm:grid-cols-2">
              {PASOS_GUIA.map(({ paso, icon: Icon, etiqueta, resumen }, index) => (
                <motion.li
                  key={paso}
                  initial={reduced ? false : { opacity: 0, x: -10 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{
                    duration: MOTION.layout,
                    delay: delay(0.14 + index * 0.065),
                    ease: MOTION.easeOut,
                  }}
                  className="flex items-start gap-3 rounded-md border border-border bg-card p-3"
                >
                  <span className="grid size-8 shrink-0 place-items-center rounded-md bg-primary-container text-primary-text">
                    <Icon className="size-4" aria-hidden="true" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-label-sm text-foreground">{etiqueta}</p>
                    <p className="text-body-sm text-muted-foreground">{resumen}</p>
                  </div>
                </motion.li>
              ))}
            </ol>
          </div>
        )}

        {/* Paso 1: Perfil con vista previa viva */}
        {step === 1 && (
          <form onSubmit={e => void handleSaveProfileStep(e)} className="space-y-4" noValidate>
            <motion.div
              initial={reduced ? false : { opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: MOTION.base, ease: MOTION.easeOut }}
              className="flex items-center gap-3 rounded-md border border-border bg-background px-3.5 py-2.5"
            >
              <UserAvatar
                src={profile.avatar}
                initials={initials}
                size={40}
                className="border border-border"
                fallbackClassName="bg-muted text-label-sm text-foreground"
              />
              <div className="min-w-0 flex-1">
                <p className="truncate text-label-sm text-foreground">{previewDisplayName}</p>
                <p className="truncate text-body-sm text-muted-foreground">
                  {previewFullName || "Así aparecerás en tus actividades y menú de cuenta"}
                </p>
              </div>
              <Badge variant="outline" size="sm" className="hidden shrink-0 sm:inline-flex">
                Vista previa
              </Badge>
            </motion.div>

            <div className="grid gap-3 md:grid-cols-3">
              <Field label="Nombre" required error={fieldErrors.firstName}>
                <Input
                  id="setup-first-name"
                  value={firstName}
                  autoComplete="given-name"
                  onChange={e => {
                    setFirstName(e.target.value)
                    if (fieldErrors.firstName) setFieldErrors(prev => ({ ...prev, firstName: undefined }))
                  }}
                />
              </Field>
              <Field label="Apellidos" required error={fieldErrors.lastName}>
                <Input
                  id="setup-last-name"
                  value={lastName}
                  autoComplete="family-name"
                  onChange={e => {
                    setLastName(e.target.value)
                    if (fieldErrors.lastName) setFieldErrors(prev => ({ ...prev, lastName: undefined }))
                  }}
                />
              </Field>
              <Field
                label="Nombre visible"
                required
                error={fieldErrors.displayName}
                hint={fieldErrors.displayName ? undefined : "Así te ven los demás en la app."}
              >
                <Input
                  id="setup-display-name"
                  value={displayName}
                  autoComplete="nickname"
                  onChange={e => {
                    setDisplayName(e.target.value)
                    if (fieldErrors.displayName) setFieldErrors(prev => ({ ...prev, displayName: undefined }))
                  }}
                />
              </Field>
            </div>
            <InlineError>{saveError}</InlineError>
            <button type="submit" className="sr-only" tabIndex={-1} aria-hidden="true">
              Siguiente
            </button>
          </form>
        )}

        {/* Paso 2: Avatar con galería animada */}
        {step === 2 && (
          <div className="space-y-4">
            <div className="flex items-center gap-2.5 text-body-md text-muted-foreground">
              <FrogMascotLazy tamano="chica" state={profile.avatar ? "done" : "idle"} showTag={false} />
              <p>Sube una foto o elige uno de los avatares. El cambio se guarda al instante.</p>
            </div>
            <AvatarPicker
              value={profile.avatar}
              initials={initials}
              onUploadFile={handleUploadAvatarFile}
              onSelectUrl={handleSelectAvatarUrl}
            />
          </div>
        )}

        {/* Paso 3: Cambiar contraseña con explicación clara y sin palabras técnicas */}
        {step === 3 && (
          <form onSubmit={e => void handlePasswordStep(e)} className="space-y-4" noValidate>
            <motion.div
              initial={reduced ? false : { opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: MOTION.base, ease: MOTION.easeOut }}
              className="flex items-start gap-3 rounded-md border border-border bg-background p-3.5"
            >
              <span className="grid size-9 shrink-0 place-items-center rounded-md bg-primary-container text-primary-text">
                <ShieldCheck className="size-4" aria-hidden="true" />
              </span>
              <div className="min-w-0 flex-1 space-y-1">
                <p className="text-label-sm text-foreground">
                  {esObligatorio ? "Cambio de contraseña obligatorio" : "Cuida tu acceso y tu trabajo diario"}
                </p>
                <p className="text-body-sm text-muted-foreground">
                  {esObligatorio
                    ? "Para continuar, elige una contraseña personal nueva. Esto mantiene el sistema seguro y protege tanto tu información personal como los registros de toda la planta."
                    : "Cambiar tu contraseña por una que solo tú conozcas ayuda a mantener el sistema seguro y a proteger tanto tu información personal como los registros de toda la planta."}
                </p>
              </div>
              {contrasenaYaLista && (
                <motion.div
                  initial={reduced ? false : { scale: 0.7, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  transition={reduced ? { duration: 0 } : SPRINGS.chip}
                  className="shrink-0"
                >
                  <Badge variant="success" size="sm">Actualizada</Badge>
                </motion.div>
              )}
            </motion.div>

            <div className="grid gap-3 sm:grid-cols-2">
              <Field
                id="setup-new-password"
                label="Nueva contraseña"
                required={esObligatorio}
                hint={esObligatorio ? "Paso necesario para proteger tu cuenta." : "Opcional si no deseas cambiarla ahora."}
              >
                <div className="relative">
                  <Input
                    id="setup-new-password"
                    type={showPassword ? "text" : "password"}
                    value={newPassword}
                    autoComplete="new-password"
                    className="pr-10"
                    onChange={e => {
                      setNewPassword(e.target.value)
                      if (saveError) setSaveError(null)
                    }}
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    aria-label={showPassword ? "Ocultar contraseña" : "Mostrar contraseña"}
                    aria-pressed={showPassword}
                    onClick={() => setShowPassword(prev => !prev)}
                    className="absolute right-1 top-1/2 size-7 -translate-y-1/2"
                  >
                    {showPassword ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}
                  </Button>
                </div>
              </Field>

              <Field id="setup-confirm-password" label="Confirmar contraseña" required={esObligatorio}>
                <div className="relative">
                  <Input
                    id="setup-confirm-password"
                    type={showConfirm ? "text" : "password"}
                    value={confirmPassword}
                    autoComplete="new-password"
                    className="pr-10"
                    onChange={e => {
                      setConfirmPassword(e.target.value)
                      if (saveError) setSaveError(null)
                    }}
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    aria-label={showConfirm ? "Ocultar confirmación" : "Mostrar confirmación"}
                    aria-pressed={showConfirm}
                    onClick={() => setShowConfirm(prev => !prev)}
                    className="absolute right-1 top-1/2 size-7 -translate-y-1/2"
                  >
                    {showConfirm ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}
                  </Button>
                </div>
              </Field>
            </div>

            {/* Requisitos vivos: cada punto se enciende con resorte al cumplirse. */}
            <ul className="grid gap-1.5 rounded-md border border-border bg-card px-3 py-2.5 text-body-sm sm:grid-cols-3">
              {[
                { ok: hasMinLength, texto: "Mínimo 8 caracteres" },
                { ok: hasLetterAndNumber, texto: "Letras y números" },
                { ok: passwordsMatch, texto: "Ambas coinciden" },
              ].map(({ ok, texto }) => (
                <li key={texto} className={cn("flex items-center gap-1.5", ok ? "text-success" : "text-muted-foreground")}>
                  <motion.span
                    initial={false}
                    animate={ok && !reduced ? { scale: [0.7, 1.2, 1] } : { scale: 1 }}
                    transition={{ duration: MOTION.base, ease: MOTION.easeOut }}
                    className="inline-flex shrink-0"
                  >
                    <BadgeCheck
                      aria-hidden="true"
                      className={cn("size-4 transition-colors duration-(--motion-fast-duration)", ok ? "text-success" : "text-border")}
                    />
                  </motion.span>
                  <span>{texto}</span>
                </li>
              ))}
            </ul>

            <InlineError>{saveError}</InlineError>
            <button type="submit" className="sr-only" tabIndex={-1} aria-hidden="true">
              Continuar
            </button>
          </form>
        )}

        {/* Paso 4: Apariencia con muestra viva de la barra y los controles reales */}
        {step === 4 && (
          <div className="space-y-3">
            {/* Muestra en vivo de cómo se ve tu cuenta con el tema, acento y letra elegidos. */}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border bg-background px-3 py-2">
              <div className="flex min-w-0 items-center gap-2">
                <span className="ui-seleccion inline-flex h-8 items-center gap-2 rounded-md px-2.5 text-body-sm font-medium text-primary-text">
                  <Palette className="size-3.5 shrink-0" aria-hidden="true" />
                  Vista en vivo
                </span>
                <span className="truncate text-body-sm text-muted-foreground">
                  {THEME_MODE_LABELS[themeMode]} · {ACCENT_LABELS[activeAccent]} · {FONT_FAMILY_LABELS[fontFamily]}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <UserAvatar
                  src={profile.avatar}
                  initials={initials}
                  size={28}
                  className="border border-border"
                  fallbackClassName="bg-muted text-body-sm text-foreground"
                />
                <span className="max-w-36 truncate text-body-sm font-medium text-foreground">
                  {previewDisplayName}
                </span>
              </div>
            </div>

            <div className="divide-y">
              <SettingsRow label="Tema">
                <ThemeModeControl value={themeMode} onChange={setThemeMode} />
              </SettingsRow>
              <SettingsRow label={isDark ? "Paleta oscura" : "Paleta clara"} htmlFor="setup-preset">
                {isDark ? (
                  <DarkPresetSelect id="setup-preset" value={darkPreset} onChange={setDarkPreset} />
                ) : (
                  <LightPresetSelect id="setup-preset" value={lightPreset} onChange={setLightPreset} />
                )}
              </SettingsRow>
              <SettingsRow label="Color de acento">
                {isDark ? (
                  <AccentPicker
                    label="Color de acento en tema oscuro"
                    value={darkAccent}
                    swatches={DARK_ACCENT_SWATCH}
                    onChange={tone => { if (isAccentTone(tone)) setDarkAccent(tone) }}
                  />
                ) : (
                  <AccentPicker
                    label="Color de acento en tema claro"
                    value={lightAccent}
                    swatches={LIGHT_ACCENT_SWATCH}
                    onChange={tone => { if (isAccentTone(tone)) setLightAccent(tone) }}
                  />
                )}
              </SettingsRow>
              <SettingsRow label="Tipografía" description="Los impresos usan Inter." htmlFor="setup-font-family">
                <FontFamilySelect id="setup-font-family" value={fontFamily} onChange={setFontFamily} />
              </SettingsRow>
              <SettingsRow label="Tamaño del texto" htmlFor="setup-font-size">
                <FontSizeSelect id="setup-font-size" value={fontSize} onChange={setFontSize} />
              </SettingsRow>
            </div>
          </div>
        )}

        {/* Paso 5: Cierre animado estilo NovedadCierre */}
        {step === 5 && (
          <div className="space-y-4">
            <div className="relative flex flex-col items-center gap-3 overflow-hidden rounded-md border border-border bg-background px-4 py-6 text-center">
              <div className="relative">
                <motion.div
                  initial={reduced ? false : { y: 10, scale: 0.85 }}
                  animate={reduced ? { y: 0, scale: 1 } : { y: [0, -10, 0], scale: [1, 1.06, 1] }}
                  transition={{ duration: MOTION.lento, ease: MOTION.easeOut }}
                >
                  <FrogMascotLazy tamano="mediana" state="done" showTag={false} followPointer />
                </motion.div>
                {!reduced &&
                  BURST_PARTICLES.map((particle, idx) => (
                    <motion.span
                      key={idx}
                      aria-hidden="true"
                      initial={{ x: 0, y: 0, rotate: 0, opacity: 0 }}
                      animate={{
                        x: [0, particle.dx, particle.dx * 1.15],
                        y: [0, particle.dy, particle.dy + 34],
                        rotate: [0, particle.rot],
                        opacity: [1, 1, 0],
                      }}
                      transition={{
                        duration: MOTION.conteo,
                        delay: 0.1,
                        times: [0, 0.45, 1],
                        ease: ["easeOut", "easeIn"],
                      }}
                      className={cn(
                        "pointer-events-none absolute left-1/2 top-1/2 h-1.5 w-2 -translate-x-1/2 -translate-y-1/2 rounded-none",
                        particle.color,
                      )}
                    />
                  ))}
              </div>

              <motion.div
                initial={reduced ? false : { scale: 0.8, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ ...SPRINGS.chip, delay: delay(0.12) }}
              >
                <Badge variant="success" size="sm">Configuración guardada</Badge>
              </motion.div>

              <motion.div
                initial={reduced ? false : { opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: MOTION.layout, delay: delay(0.18), ease: MOTION.easeOut }}
                className="max-w-md space-y-1"
              >
                <h3 className="text-heading-md text-foreground">
                  {greetingName ? `Todo listo, ${greetingName}` : "Todo listo para empezar"}
                </h3>
                <p className="text-body-md text-muted-foreground">
                  Puedes volver a ajustar tu perfil, tu avatar o el diseño cuando lo necesites desde Ajustes.
                </p>
              </motion.div>
            </div>

            <motion.div
              initial={reduced ? false : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: MOTION.layout, delay: delay(0.24), ease: MOTION.easeOut }}
              className="flex flex-wrap items-center gap-3 rounded-md border border-border bg-card px-3.5 py-3"
            >
              <UserAvatar
                src={profile.avatar}
                initials={initials}
                size={44}
                className="border border-border"
                fallbackClassName="bg-muted text-label-sm text-foreground"
              />
              <div className="min-w-0 flex-1">
                <p className="truncate text-label-sm text-foreground">{previewDisplayName}</p>
                <p className="truncate text-body-sm text-muted-foreground">
                  {THEME_MODE_LABELS[themeMode]} · {ACCENT_LABELS[activeAccent]} · {FONT_FAMILY_LABELS[fontFamily]}
                </p>
              </div>
              {passwordSaved && (
                <Badge variant="success" size="sm">Contraseña nueva</Badge>
              )}
            </motion.div>
          </div>
        )}
      </ModalViews>

      {step === 0 && (
        <ModalFooter
          secondaryAction={esObligatorio ? undefined : { label: "Ahora no", variant: "ghost", onClick: cerrar }}
          onConfirm={() => goTo(1)}
          confirmLabel="Comenzar"
          confirmIcon={<ArrowRight aria-hidden="true" />}
        />
      )}

      {step === 1 && (
        <ModalFooter
          secondaryAction={esObligatorio ? undefined : { label: "Omitir", variant: "ghost", onClick: cerrar }}
          onCancel={() => goTo(0)}
          cancelLabel="Atrás"
          onConfirm={() => void handleSaveProfileStep()}
          confirmLabel="Siguiente"
          saving={saving}
        />
      )}

      {step === 2 && (
        <ModalFooter
          secondaryAction={esObligatorio ? undefined : { label: "Omitir", variant: "ghost", onClick: cerrar }}
          onCancel={() => goTo(1)}
          cancelLabel="Atrás"
          onConfirm={() => goTo(3)}
          confirmLabel="Siguiente"
        />
      )}

      {step === 3 && (
        <ModalFooter
          secondaryAction={
            esObligatorio
              ? undefined
              : {
                  label: "Saltar este paso",
                  variant: "ghost",
                  onClick: () => {
                    setNewPassword("")
                    setConfirmPassword("")
                    goTo(4)
                  },
                }
          }
          onCancel={() => goTo(2)}
          cancelLabel="Atrás"
          onConfirm={() => void handlePasswordStep()}
          confirmLabel={esObligatorio || hasTypedPassword ? "Guardar y seguir" : "Siguiente"}
          confirmDisabled={(esObligatorio || hasTypedPassword) && !passwordReady}
          saving={saving}
        />
      )}

      {step === 4 && (
        <ModalFooter
          secondaryAction={{ label: "Restablecer", variant: "ghost", onClick: resetTheme }}
          onCancel={() => goTo(3)}
          cancelLabel="Atrás"
          onConfirm={() => void handleGoToFinish()}
          confirmLabel="Finalizar"
          confirmIcon={<BadgeCheck aria-hidden="true" />}
          saving={saving}
        />
      )}

      {step === 5 && (
        <ModalFooter
          onConfirm={handleCloseAfterFinish}
          confirmLabel="Ir a mi espacio"
        />
      )}
    </ResponsiveShell>
  )
}
