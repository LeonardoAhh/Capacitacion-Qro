"use client"

import { useEffect, useState } from "react"
import { Plus, RotateCcw, Star, X } from "lucide-react"
import { InlineError } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Field } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Skeleton } from "@/components/ui/skeleton"
import { Textarea } from "@/components/ui/textarea"
import {
  DEFAULT_PREFERENCIAS_ASISTENTE,
  ESTILO_ASISTENTE_LABELS,
  MAX_FAVORITAS_ASISTENTE,
  MAX_FIRMA_ASISTENTE,
  MAX_INSTRUCCIONES_ASISTENTE,
  MODO_ASISTENTE_LABELS,
  normalizarPreferenciasAsistente,
  TRATO_ASISTENTE_LABELS,
  type EstiloAsistente,
  type ModoPreferidoAsistente,
  type PreferenciasAsistente,
  type TratoAsistente,
} from "@/lib/asistente/preferencias"
import { useProfile } from "@/lib/hooks/useProfile"
import { useUser } from "@/lib/hooks/useUser"
import { notify } from "@/lib/notify"
import { SettingsRow } from "./SettingsPrimitives"

const CONTROL = "w-full sm:w-56"

/** Personalización de Darío: estilo, trato, modo, firma, indicaciones propias y consultas favoritas. */
export function AssistantSettings() {
  const { user } = useUser()
  const { profile, loading, updateProfile } = useProfile(user?.id)
  const [prefs, setPrefs] = useState<PreferenciasAsistente>(DEFAULT_PREFERENCIAS_ASISTENTE)
  const [nuevaFavorita, setNuevaFavorita] = useState("")
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [dirty, setDirty] = useState(false)

  useEffect(() => {
    if (!profile) return
    setPrefs(normalizarPreferenciasAsistente(profile.themePreferences?.asistente))
    setDirty(false)
  }, [profile])

  const actualizar = <K extends keyof PreferenciasAsistente>(campo: K, valor: PreferenciasAsistente[K]) => {
    setPrefs(prev => ({ ...prev, [campo]: valor }))
    setDirty(true)
    setSaveError(null)
  }

  const agregarFavorita = () => {
    const limpia = nuevaFavorita.trim().slice(0, 140)
    if (!limpia) return
    if (prefs.favoritas.length >= MAX_FAVORITAS_ASISTENTE) return
    if (prefs.favoritas.some(f => f.toLowerCase() === limpia.toLowerCase())) {
      setNuevaFavorita("")
      return
    }
    actualizar("favoritas", [...prefs.favoritas, limpia])
    setNuevaFavorita("")
  }

  const quitarFavorita = (indice: number) => {
    actualizar("favoritas", prefs.favoritas.filter((_, i) => i !== indice))
  }

  const guardar = async (datos: PreferenciasAsistente = prefs) => {
    setSaving(true)
    setSaveError(null)
    const limpio = normalizarPreferenciasAsistente(datos)
    const res = await updateProfile({ themePreferences: { asistente: limpio } }, { silent: true })
    setSaving(false)
    if (res.success) {
      setPrefs(limpio)
      setDirty(false)
      notify.success("Preferencias del asistente guardadas")
    } else {
      setSaveError(res.error || "No se pudieron guardar los cambios.")
    }
  }

  const restablecer = () => {
    const base = { ...DEFAULT_PREFERENCIAS_ASISTENTE, favoritas: [] }
    setPrefs(base)
    void guardar(base)
  }

  if (loading && !profile) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-12 w-full rounded-md" />
        <Skeleton className="h-12 w-full rounded-md" />
        <Skeleton className="h-24 w-full rounded-md" />
      </div>
    )
  }

  return (
    <div className="divide-y divide-border">
      <SettingsRow
        label="Estilo"
        description="Cómo quieres que te responda Darío."
        htmlFor="asistente-estilo"
      >
        <Select value={prefs.estilo} onValueChange={v => actualizar("estilo", v as EstiloAsistente)}>
          <SelectTrigger id="asistente-estilo" className={CONTROL}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {(Object.entries(ESTILO_ASISTENTE_LABELS) as [EstiloAsistente, string][]).map(([key, label]) => (
              <SelectItem key={key} value={key}>{label}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </SettingsRow>

      <SettingsRow
        label="Trato"
        description="Cómo quieres que te hable."
        htmlFor="asistente-trato"
      >
        <Select value={prefs.trato} onValueChange={v => actualizar("trato", v as TratoAsistente)}>
          <SelectTrigger id="asistente-trato" className={CONTROL}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {(Object.entries(TRATO_ASISTENTE_LABELS) as [TratoAsistente, string][]).map(([key, label]) => (
              <SelectItem key={key} value={key}>{label}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </SettingsRow>

      <SettingsRow
        label="Nivel de respuesta"
        description="Respuestas más rápidas o más completas."
        htmlFor="asistente-modo"
      >
        <Select value={prefs.modo} onValueChange={v => actualizar("modo", v as ModoPreferidoAsistente)}>
          <SelectTrigger id="asistente-modo" className={CONTROL}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {(Object.entries(MODO_ASISTENTE_LABELS) as [ModoPreferidoAsistente, string][]).map(([key, label]) => (
              <SelectItem key={key} value={key}>{label}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </SettingsRow>

      <div className="space-y-4 py-4">
        <Field
          label="Firma"
          hint="Para los avisos que redacte Darío."
          aside={<span className="text-body-sm text-muted-foreground">{prefs.firma.length}/{MAX_FIRMA_ASISTENTE}</span>}
        >
          <Input
            value={prefs.firma}
            maxLength={MAX_FIRMA_ASISTENTE}
            placeholder={profile?.displayName || "Tu nombre o puesto"}
            onChange={e => actualizar("firma", e.target.value)}
          />
        </Field>

        <Field
          label="Indicaciones"
          hint="Qué quieres que tome en cuenta al responderte."
          aside={<span className="text-body-sm text-muted-foreground">{prefs.instrucciones.length}/{MAX_INSTRUCCIONES_ASISTENTE}</span>}
        >
          <Textarea
            rows={3}
            value={prefs.instrucciones}
            maxLength={MAX_INSTRUCCIONES_ASISTENTE}
            placeholder="Ej. Incluye el número de empleado y enfócate primero en Producción."
            onChange={e => actualizar("instrucciones", e.target.value)}
          />
        </Field>
      </div>

      <div className="space-y-3 py-4">
        <Field
          label="Preguntas favoritas"
          hint="Aparecen al abrir el chat."
          aside={<span className="text-body-sm text-muted-foreground">{prefs.favoritas.length}/{MAX_FAVORITAS_ASISTENTE}</span>}
        >
          <div className="flex gap-2">
            <Input
              value={nuevaFavorita}
              maxLength={140}
              disabled={prefs.favoritas.length >= MAX_FAVORITAS_ASISTENTE}
              placeholder="Ej. ¿Cómo va el ausentismo de hoy por área?"
              onChange={e => setNuevaFavorita(e.target.value)}
              onKeyDown={e => {
                if (e.key === "Enter") {
                  e.preventDefault()
                  agregarFavorita()
                }
              }}
            />
            <Button
              type="button"
              variant="outline"
              onClick={agregarFavorita}
              disabled={!nuevaFavorita.trim() || prefs.favoritas.length >= MAX_FAVORITAS_ASISTENTE}
            >
              <Plus className="size-4" aria-hidden="true" />
              Agregar
            </Button>
          </div>
        </Field>

        {prefs.favoritas.length > 0 && (
          <ul className="divide-y overflow-hidden rounded-md border border-border bg-(--card-surface)">
            {prefs.favoritas.map((texto, idx) => (
              <li key={texto} className="flex min-h-(--control-height-sm) items-center gap-2 px-3 py-1.5">
                <Star className="size-3.5 shrink-0 text-primary-text" aria-hidden="true" />
                <span className="min-w-0 flex-1 truncate text-body-sm text-foreground">{texto}</span>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  destructive
                  aria-label={`Quitar "${texto}"`}
                  onClick={() => quitarFavorita(idx)}
                >
                  <X className="size-3.5" aria-hidden="true" />
                </Button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 pt-4">
        <Button type="button" variant="ghost" size="sm" onClick={restablecer} disabled={saving}>
          <RotateCcw className="size-4" aria-hidden="true" />
          Restablecer
        </Button>
        <div className="flex items-center gap-3">
          <InlineError>{saveError}</InlineError>
          <Button type="button" onClick={() => void guardar()} disabled={!dirty || saving} loading={saving}>
            Guardar cambios
          </Button>
        </div>
      </div>
    </div>
  )
}
