"use client"

import { useCallback, useEffect, useState } from "react"
import { RefreshCw } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"
import { ROLE_POLICIES, toAppRole } from "@/lib/constants/roles"
import { supabase } from "@/lib/supabase/client"
import { describeSupabaseError } from "@/lib/supabase/errors"
import { CONECTADO_MS, formatoVersion, leerVersionPublicada } from "@/lib/version-app"
import { SettingsGroup } from "./SettingsPrimitives"
import { Pista } from "@/components/ui/tooltip"

type Cuenta = {
  user_id: string
  display_name: string | null
  email: string | null
  role: string | null
  visto_en: string | null
  version_app: string | null
}

const NOTE = "py-2 text-body-md text-muted-foreground"
const ACCOUNTS_GRID = "grid grid-cols-1 gap-3 pt-2 sm:grid-cols-2"

/** "Ahora", "Hace 12 min", "Hace 3 h", "Hace 2 días" o la fecha; "Sin actividad" si nunca avisó. */
function ultimaVez(vistoEn: string | null, ahora: number): string {
  if (!vistoEn) return "Sin actividad"
  const diferencia = ahora - new Date(vistoEn).getTime()
  if (diferencia < CONECTADO_MS) return "Ahora"
  const minutos = Math.round(diferencia / 60_000)
  if (minutos < 60) return `Hace ${minutos} min`
  const horas = Math.round(minutos / 60)
  if (horas < 24) return `Hace ${horas} h`
  const dias = Math.round(horas / 24)
  if (dias <= 7) return `Hace ${dias} día${dias === 1 ? "" : "s"}`
  return new Date(vistoEn).toLocaleDateString("es-MX", { dateStyle: "medium" })
}

/** Celda de cuenta en cuadrícula 2x2: nombre/rol a la izquierda, estatus/tiempo a la derecha. */
function CuentaItem({ cuenta, ahora, publicada }: { cuenta: Cuenta; ahora: number; publicada: string }) {
  const nombre = cuenta.display_name?.trim() || cuenta.email || "Sin nombre"
  const rol = ROLE_POLICIES[toAppRole(cuenta.role)].label
  const enLinea = Boolean(cuenta.visto_en && ahora - new Date(cuenta.visto_en).getTime() < CONECTADO_MS)
  const atrasada = Boolean(publicada && cuenta.version_app && cuenta.version_app !== publicada)
  const alDia = Boolean(publicada && cuenta.version_app && cuenta.version_app === publicada)
  const tiempo = ultimaVez(cuenta.visto_en, ahora)

  return (
    <Pista texto={cuenta.email ?? undefined}><li
      className="flex flex-col justify-between gap-2 rounded-md border border-border p-3"
    >
      <div className="flex items-start justify-between gap-2">
        <span className="min-w-0 truncate text-label-sm text-foreground">{nombre}</span>
        {atrasada ? (
          <Pista texto={`Tiene la del ${formatoVersion(cuenta.version_app ?? "")}`}><Badge variant="warning" size="sm">
            Desactualizada
          </Badge></Pista>
        ) : enLinea ? (
          <Badge variant="success" size="sm">En línea</Badge>
        ) : alDia ? (
          <Badge variant="success" size="sm">Al día</Badge>
        ) : (
          <Badge variant="outline" size="sm">Inactiva</Badge>
        )}
      </div>
      <div className="flex items-center justify-between gap-2 text-body-sm text-muted-foreground">
        <span className="min-w-0 truncate">{rol}</span>
        <span className="shrink-0 tabular-nums">{tiempo}</span>
      </div>
    </li></Pista>
  )
}

/**
 * Cuentas del sistema (solo dev): quién está conectado ahora (avisó en los últimos 5 minutos) y
 * quién tiene una versión anterior a la publicada. Cada sesión avisa con ActivityReporter.
 */
export function UsersSettings() {
  const [cuentas, setCuentas] = useState<Cuenta[] | null>(null)
  const [publicada, setPublicada] = useState("")
  const [ahora, setAhora] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const [cargando, setCargando] = useState(false)

  const cargar = useCallback(async () => {
    setCargando(true)
    try {
      const [{ data, error: consulta }, version] = await Promise.all([
        supabase.from("profiles").select("user_id, display_name, email, role, visto_en, version_app")
          .order("visto_en", { ascending: false, nullsFirst: false }),
        leerVersionPublicada(),
      ])
      if (consulta) throw consulta
      setCuentas((data ?? []) as Cuenta[])
      setPublicada(version)
      setAhora(Date.now())
      setError(null)
    } catch (err) {
      setError(describeSupabaseError(err, "No se pudieron cargar las cuentas"))
    } finally {
      setCargando(false)
    }
  }, [])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- carga inicial al abrir la sección.
    void cargar()
  }, [cargar])

  const conectadas = (cuentas ?? []).filter(cuenta => cuenta.visto_en && ahora - new Date(cuenta.visto_en).getTime() < CONECTADO_MS)
  const inactivas = (cuentas ?? []).filter(cuenta => !conectadas.includes(cuenta))
  const desactualizadas = (cuentas ?? []).filter(cuenta => publicada && cuenta.version_app && cuenta.version_app !== publicada).length

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <p className="min-w-0 text-body-sm text-muted-foreground">
          {publicada ? <>Versión publicada: <span className="text-foreground">{formatoVersion(publicada)}</span></> : "No se pudo leer la versión publicada."}
          {desactualizadas > 0 && ` · ${desactualizadas} ${desactualizadas === 1 ? "cuenta desactualizada" : "cuentas desactualizadas"}`}
        </p>
        <Button type="button" variant="ghost" size="icon-sm" className="shrink-0" onClick={() => void cargar()} disabled={cargando} aria-label="Volver a consultar">
          <RefreshCw aria-hidden="true" className={cargando ? "motion-safe:animate-spin" : undefined} />
        </Button>
      </div>

      {error ? (
        <Card className="p-(--card-padding)">
          <p role="alert" className="text-body-md text-destructive">{error}</p>
        </Card>
      ) : !cuentas ? (
        <Card role="status" aria-label="Cargando cuentas" className="grid grid-cols-1 gap-3 p-(--card-padding) sm:grid-cols-2">
          {Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="h-18 w-full rounded-md" />)}
        </Card>
      ) : (
        <>
          <SettingsGroup title={`Conectados ahora · ${conectadas.length}`}>
            {conectadas.length === 0 ? (
              <p className={NOTE}>Nadie tiene la app abierta en este momento.</p>
            ) : (
              <ul className={ACCOUNTS_GRID}>
                {conectadas.map(cuenta => (
                  <CuentaItem key={cuenta.user_id} cuenta={cuenta} ahora={ahora} publicada={publicada} />
                ))}
              </ul>
            )}
          </SettingsGroup>

          {inactivas.length > 0 && (
            <SettingsGroup title={`Sin actividad reciente · ${inactivas.length}`}>
              <ul className={ACCOUNTS_GRID}>
                {inactivas.map(cuenta => (
                  <CuentaItem key={cuenta.user_id} cuenta={cuenta} ahora={ahora} publicada={publicada} />
                ))}
              </ul>
            </SettingsGroup>
          )}
        </>
      )}
    </div>
  )
}
