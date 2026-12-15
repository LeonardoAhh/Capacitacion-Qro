"use client"

import { useState } from "react"
import Link from "next/link"
import { ArrowRight } from "lucide-react"
import { InlineError } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Skeleton } from "@/components/ui/skeleton"
import { Switch } from "@/components/ui/switch"
import { MaintenancePreview } from "@/components/maintenance-preview"
import { useMaintenanceMode, type MaintenanceVariant } from "@/lib/hooks/useMaintenanceMode"
import { notify } from "@/lib/notify"
import { ASSIGNMENTS_PATH, CATALOGOS_PATH } from "@/lib/navigation"
import { SettingsGroup, SettingsRow } from "./SettingsPrimitives"
import { AsistenteSinRespuesta } from "./asistente-sin-respuesta"

const UNITS = [
  { value: "60", label: "Minutos" },
  { value: "3600", label: "Horas" },
  { value: "86400", label: "Días" },
]

const VARIANTS: { value: MaintenanceVariant; label: string }[] = [
  { value: "maintenance", label: "Mantenimiento" },
  { value: "outage", label: "Servicio no disponible (503)" },
]

/** Opciones avanzadas: pausar la app por mantenimiento o indisponibilidad, asignar evaluadores y catálogos. */
export function DeveloperSettings({ onNavigate }: { onNavigate?: () => void }) {
  const { isMaintenance, variant, endsAt, toggleMaintenance, loading, saving } = useMaintenanceMode()
  const [chosenVariant, setChosenVariant] = useState<MaintenanceVariant | null>(null)
  const activeVariant: MaintenanceVariant = isMaintenance ? variant : (chosenVariant ?? variant)
  const [duration, setDuration] = useState("30")
  const [unit, setUnit] = useState("60")
  const seconds = Number(duration) * Number(unit)
  const validDuration = duration.trim() !== "" && Number.isFinite(seconds) && seconds >= 60 && seconds <= 365 * 86400
  const busy = loading || saving

  const fin = isMaintenance && activeVariant === "maintenance" && endsAt && Number.isFinite(Date.parse(endsAt))
    ? new Date(endsAt).toLocaleString("es-MX", { dateStyle: "medium", timeStyle: "short" })
    : null

  // El resultado se avisa con toast; el modal solo muestra la validación del campo.
  const saveMaintenance = async (active: boolean, nextVariant: MaintenanceVariant = activeVariant) => {
    const success = await toggleMaintenance(active, seconds, nextVariant)
    if (success) {
      notify.success(
        !active
          ? "Bloqueo desactivado"
          : nextVariant === "outage"
            ? "Servicio no disponible (503) activado"
            : "Mantenimiento activado",
      )
    } else {
      notify.error("No se pudo cambiar el estado de acceso")
    }
  }

  const handleVariantChange = (next: string) => {
    const nextVariant: MaintenanceVariant = next === "outage" ? "outage" : "maintenance"
    setChosenVariant(nextVariant)
    if (isMaintenance) void saveMaintenance(true, nextVariant)
  }

  return (
    <div className="space-y-8">
      <SettingsGroup title="Acceso a la app">
        <SettingsRow label="Pausar la app" description="Nadie entra en producción hasta que la reactives." htmlFor="maintenance-mode">
          {loading ? (
            <Skeleton className="h-6 w-11 rounded-md" aria-label="Cargando estado de mantenimiento" />
          ) : (
            <Switch id="maintenance-mode" checked={isMaintenance} onCheckedChange={checked => void saveMaintenance(checked)}
              disabled={busy || (!isMaintenance && activeVariant === "maintenance" && !validDuration)} />
          )}
        </SettingsRow>
        <SettingsRow label="Pantalla" description="Lo que se muestra cuando la app está pausada." htmlFor="maintenance-variant">
          <Select value={activeVariant} onValueChange={handleVariantChange} disabled={busy}>
            <SelectTrigger id="maintenance-variant" className="w-full sm:w-56"><SelectValue /></SelectTrigger>
            <SelectContent>
              {VARIANTS.map(({ value, label }) => <SelectItem key={value} value={value}>{label}</SelectItem>)}
            </SelectContent>
          </Select>
        </SettingsRow>
        {activeVariant === "maintenance" && (
          <>
            <SettingsRow label="Tiempo estimado" htmlFor="maintenance-duration"
              description={fin ? `Termina aprox. el ${fin.endsWith(".") ? fin : `${fin}.`}` : "Se muestra como cuenta regresiva."}>
              <div className="flex w-full items-center gap-2 sm:w-auto">
                <Input id="maintenance-duration" type="number" min="1" step="1" value={duration} onChange={event => setDuration(event.target.value)}
                  disabled={busy} aria-invalid={!validDuration} className="w-20" />
                <Select value={unit} onValueChange={setUnit} disabled={busy}>
                  <SelectTrigger aria-label="Unidad de tiempo" className="w-28"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {UNITS.map(({ value, label }) => <SelectItem key={value} value={value}>{label}</SelectItem>)}
                  </SelectContent>
                </Select>
                {isMaintenance && (
                  <Button type="button" variant="outline" size="sm" onClick={() => void saveMaintenance(true)} disabled={busy || !validDuration}>
                    Reiniciar
                  </Button>
                )}
              </div>
            </SettingsRow>
            {!validDuration && <InlineError className="py-2">Escribe un tiempo de 1 minuto a 365 días.</InlineError>}
          </>
        )}
        <SettingsRow label="Vista previa" description="Lo que verá el equipo. No activa nada.">
          <MaintenancePreview seconds={validDuration ? seconds : null} variant={activeVariant} />
        </SettingsRow>
      </SettingsGroup>

      <SettingsGroup title="Evaluaciones">
        <SettingsRow label="Asignar evaluadores" description="Áreas y personas por cuenta.">
          <Button asChild variant="outline" size="sm">
            <Link href={ASSIGNMENTS_PATH} onClick={onNavigate}>Abrir<ArrowRight aria-hidden="true" /></Link>
          </Button>
        </SettingsRow>
      </SettingsGroup>

      <SettingsGroup title="Organización">
        <SettingsRow label="Catálogos" description="Departamentos, áreas, jefes y grupos.">
          <Button asChild variant="outline" size="sm">
            <Link href={CATALOGOS_PATH} onClick={onNavigate}>Abrir<ArrowRight aria-hidden="true" /></Link>
          </Button>
        </SettingsRow>
      </SettingsGroup>

      <AsistenteSinRespuesta />
    </div>
  )
}
