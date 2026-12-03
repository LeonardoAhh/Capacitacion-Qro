"use client"

import { useCallback, useEffect, useState } from "react"
import { RefreshCw } from "lucide-react"
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { ROLE_POLICIES, toAppRole } from "@/lib/constants/roles"
import { supabase } from "@/lib/supabase/client"
import { describeSupabaseError } from "@/lib/supabase/errors"
import { CONECTADO_MS, formatoVersion, leerVersionPublicada } from "@/lib/version-app"
import { SettingsGroup } from "./SettingsPrimitives"

type Cuenta = {
  user_id: string
  display_name: string | null
  email: string | null
  role: string | null
  visto_en: string | null
  version_app: string | null
}

const NOTE = "py-3 text-body-md text-muted-foreground"

/** "En línea", "Hace 12 min", "Hace 3 h", "Hace 2 días" o la fecha; "Sin actividad" si nunca avisó. */
function ultimaVez(vistoEn: string | null, ahora: number): string {
  if (!vistoEn) return "Sin actividad"
  const diferencia = ahora - new Date(vistoEn).getTime()
  if (diferencia < CONECTADO_MS) return "En línea"
  const minutos = Math.round(diferencia / 60_000)
  if (minutos < 60) return `Hace ${minutos} min`
  const horas = Math.round(minutos / 60)
  if (horas < 24) return `Hace ${horas} h`
  const dias = Math.round(horas / 24)
  if (dias <= 7) return `Hace ${dias} día${dias === 1 ? "" : "s"}`
  return new Date(vistoEn).toLocaleDateString("es-MX", { dateStyle: "medium" })
}

/** Una cuenta por línea: nombre, rol y última vez; insignia solo si su versión quedó atrás. */
function FilaCuenta({ cuenta, ahora, publicada }: { cuenta: Cuenta; ahora: number; publicada: string }) {
  const nombre = cuenta.display_name?.trim() || cuenta.email || "Sin nombre"
  const rol = ROLE_POLICIES[toAppRole(cuenta.role)].label
  const atrasada = Boolean(publicada && cuenta.version_app && cuenta.version_app !== publicada)
  return (
    <li className="flex min-h-11 items-center justify-between gap-3 py-1.5" title={cuenta.email ?? undefined}>
      <span className="min-w-0 truncate text-label-sm text-foreground">{nombre}</span>
      <span className="flex shrink-0 items-center gap-2 text-body-sm text-muted-foreground">
        <span className="hidden sm:inline">{rol} ·</span>
        {ultimaVez(cuenta.visto_en, ahora)}
        {atrasada && <Badge variant="warning" size="sm" title={`Tiene la del ${formatoVersion(cuenta.version_app ?? "")}`}>Desactualizada</Badge>}
      </span>
    </li>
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
        <p role="alert" className="py-3 text-body-md text-destructive">{error}</p>
      ) : !cuentas ? (
        <div role="status" aria-label="Cargando cuentas" className="space-y-2">
          {Array.from({ length: 4 }, (_, i) => <Skeleton key={i} className="h-11 w-full" />)}
        </div>
      ) : (
        <>
          <SettingsGroup title={`Conectados ahora · ${conectadas.length}`}>
            {conectadas.length === 0
              ? <p className={NOTE}>Nadie tiene la app abierta en este momento.</p>
              : <ul className="divide-y">{conectadas.map(cuenta => <FilaCuenta key={cuenta.user_id} cuenta={cuenta} ahora={ahora} publicada={publicada} />)}</ul>}
          </SettingsGroup>

          {/* Plegadas: casi siempre son la mayoría y no hace falta verlas para saber quién está. */}
          {inactivas.length > 0 && (
            <Accordion type="single" collapsible>
              <AccordionItem value="inactivas" className="border-b-0">
                <AccordionTrigger className="text-eyebrow uppercase text-muted-foreground hover:text-foreground hover:no-underline">
                  Sin actividad reciente · {inactivas.length}
                </AccordionTrigger>
                <AccordionContent className="pb-0">
                  <ul className="divide-y">{inactivas.map(cuenta => <FilaCuenta key={cuenta.user_id} cuenta={cuenta} ahora={ahora} publicada={publicada} />)}</ul>
                </AccordionContent>
              </AccordionItem>
            </Accordion>
          )}
        </>
      )}
    </div>
  )
}
