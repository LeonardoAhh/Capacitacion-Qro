"use client"

import { useRef, useState, type ChangeEvent } from "react"
import Avvvatars from "avvvatars-react"
import { AnimatePresence, motion } from "framer-motion"
import { BadgeCheck, Shapes, Shuffle, Trash2, Type, Upload } from "lucide-react"
import { useAppReducedMotion } from "@/components/app-transition"
import { InlineError } from "@/components/ui/alert"
import { UserAvatar } from "@/components/ui/avatar"
import { Button } from "@/components/ui/button"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Pista } from "@/components/ui/tooltip"
import {
  obtenerLoteAvvvatars,
  parsearAvvvatar,
  TOTAL_LOTES_AVVVATAR,
  type AvvvatarStyle,
} from "@/lib/avatars"
import { MOTION, SPRINGS } from "@/lib/motion"
import { cn } from "@/lib/utils"

const MAX_AVATAR_BYTES = 2 * 1024 * 1024
const ACCEPTED_TYPES = "image/jpeg,image/png,image/gif,image/webp"

interface AvatarPickerProps {
  /** URL actual del avatar (foto subida o valor `avvvatar:...`). */
  value: string
  /** Iniciales de respaldo cuando no hay imagen o al usar estilo de iniciales. */
  initials: string
  /** Sube un archivo de imagen y devuelve éxito o mensaje de error. */
  onUploadFile: (file: File) => Promise<{ success: boolean; error?: string }>
  /** Selecciona un avatar de la galería o quita el actual (cadena vacía). */
  onSelectUrl: (url: string) => Promise<{ success: boolean; error?: string }>
  /** Deshabilita controles mientras guarda algo externo. */
  disabled?: boolean
}

/** Selector compartido de foto o Avvvatars (formas e iniciales) para Ajustes > Perfil y guía inicial. */
export function AvatarPicker({
  value,
  initials,
  onUploadFile,
  onSelectUrl,
  disabled = false,
}: AvatarPickerProps) {
  const reduced = useAppReducedMotion()
  const fileInputRef = useRef<HTMLInputElement>(null)
  const initialStyle = parsearAvvvatar(value)?.style ?? "shape"
  const [style, setStyle] = useState<AvvvatarStyle>(initialStyle)
  const [lote, setLote] = useState(0)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const opciones = obtenerLoteAvvvatars(lote, style)

  const handleFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (!file) return
    if (fileInputRef.current) fileInputRef.current.value = ""

    if (!file.type.startsWith("image/")) {
      setError("Elige una imagen JPG, PNG, GIF o WebP.")
      return
    }
    if (file.size > MAX_AVATAR_BYTES) {
      setError("La imagen supera 2 MB. Elige una más ligera.")
      return
    }

    setBusy(true)
    setError(null)
    const result = await onUploadFile(file)
    if (!result.success) {
      setError(result.error || "No se pudo subir la foto. Inténtalo de nuevo.")
    }
    setBusy(false)
  }

  const handlePick = async (url: string) => {
    if (busy || disabled || url === value) return
    setBusy(true)
    setError(null)
    const result = await onSelectUrl(url)
    if (!result.success) {
      setError(result.error || "No se pudo cambiar el avatar. Inténtalo de nuevo.")
    }
    setBusy(false)
  }

  const controlsDisabled = busy || disabled

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3.5 rounded-md border border-border bg-background p-3">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={value || "sin-avatar"}
            initial={reduced ? false : { scale: 0.86, opacity: 0.4 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={reduced ? undefined : { scale: 0.9, opacity: 0 }}
            transition={reduced ? { duration: 0 } : SPRINGS.chip}
            className="shrink-0"
          >
            <UserAvatar
              src={value}
              initials={initials}
              size={64}
              className="border border-border"
              fallbackClassName="bg-muted text-heading-md text-foreground"
            />
          </motion.div>
        </AnimatePresence>

        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => fileInputRef.current?.click()}
              loading={busy}
              disabled={disabled}
            >
              <Upload aria-hidden="true" />
              Subir foto
            </Button>
            {value && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                destructive
                disabled={controlsDisabled}
                onClick={() => void handlePick("")}
              >
                <Trash2 aria-hidden="true" />
                Quitar
              </Button>
            )}
          </div>
          <p className="text-body-sm text-muted-foreground">
            Imagen cuadrada hasta 2 MB, o elige una forma o color con tus iniciales.
          </p>
          <input
            ref={fileInputRef}
            type="file"
            accept={ACCEPTED_TYPES}
            onChange={handleFileChange}
            className="hidden"
            aria-label="Subir foto de perfil"
          />
        </div>
      </div>

      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Tabs value={style} onValueChange={next => { if (next === "shape" || next === "character") setStyle(next) }}>
            <TabsList aria-label="Tipo de avatar">
              <TabsTrigger value="shape">
                <Shapes aria-hidden="true" />
                Formas
              </TabsTrigger>
              <TabsTrigger value="character">
                <Type aria-hidden="true" />
                Iniciales
              </TabsTrigger>
            </TabsList>
          </Tabs>

          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={controlsDisabled}
            onClick={() => setLote(prev => (prev + 1) % TOTAL_LOTES_AVVVATAR)}
          >
            <Shuffle aria-hidden="true" />
            Ver otros
          </Button>
        </div>

        <div
          key={`${style}-${lote}`}
          role="group"
          aria-label={style === "shape" ? "Galería de avatares con formas" : "Galería de avatares con iniciales"}
          className="grid grid-cols-4 gap-2 sm:grid-cols-6"
        >
          {opciones.map((item, index) => {
            const selected = value === item.value
            return (
              <Pista key={item.id} texto={item.label}>
                <motion.button
                  type="button"
                  aria-pressed={selected}
                  aria-label={item.label}
                  disabled={controlsDisabled}
                  onClick={() => void handlePick(item.value)}
                  initial={reduced ? false : { opacity: 0, y: 8, scale: 0.94 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  whileTap={reduced ? undefined : { scale: 0.94 }}
                  transition={
                    reduced
                      ? { duration: 0 }
                      : { duration: MOTION.base, delay: Math.min(index * 0.025, 0.25), ease: MOTION.easeOut }
                  }
                  className={cn(
                    "relative flex min-h-11 items-center justify-center rounded-md border p-1.5 transition-colors duration-(--motion-fast-duration)",
                    "disabled:cursor-not-allowed disabled:opacity-50",
                    selected
                      ? "ui-seleccion border-primary"
                      : "border-border bg-card hover:bg-row-hover",
                  )}
                >
                  <span aria-hidden="true" className="inline-flex overflow-hidden rounded-full">
                    <Avvvatars
                      value={item.seed}
                      style={style}
                      displayValue={style === "character" ? initials : undefined}
                      size={44}
                    />
                  </span>
                  <AnimatePresence>
                    {selected && (
                      <motion.span
                        aria-hidden="true"
                        initial={reduced ? false : { scale: 0.4, opacity: 0 }}
                        animate={{ scale: 1, opacity: 1 }}
                        exit={reduced ? undefined : { scale: 0.4, opacity: 0 }}
                        transition={reduced ? { duration: 0 } : SPRINGS.chip}
                        className="absolute right-1 top-1 flex size-4 items-center justify-center rounded-full bg-card text-primary-text"
                      >
                        <BadgeCheck className="size-3.5" />
                      </motion.span>
                    )}
                  </AnimatePresence>
                </motion.button>
              </Pista>
            )
          })}
        </div>
      </div>

      <InlineError>{error}</InlineError>
    </div>
  )
}
