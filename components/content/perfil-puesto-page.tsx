"use client"

import { useEffect, useState } from "react"
import { ClipboardList } from "lucide-react"
import { Card, CardContent } from "@/components/ui/card"
import { EmptyState } from "@/components/ui/empty-state"
import { formatDiaCompleto } from "@/components/ui/month-calendar"
import { RecordField } from "@/components/ui/record-field"
import { Skeleton } from "@/components/ui/skeleton"
import { useReclutadores } from "@/lib/reclutamiento/reclutadores"
import { supabase } from "@/lib/supabase/client"
import { nombrePropio } from "@/lib/texto/nombre-propio"

interface EmpleadoPerfil {
  nombre: string
  fecha_ingreso: string | null
  reclutador_id: string | null
}

/** Perfil de puesto de un empleado de Plantilla (llega con ?empleado=número). */
export function PerfilPuestoPage({ numeroEmpleado }: { numeroEmpleado: string | null }) {
  // undefined: cargando; null: no se encontró.
  const [empleado, setEmpleado] = useState<EmpleadoPerfil | null | undefined>(numeroEmpleado ? undefined : null)
  const reclutadores = useReclutadores()

  useEffect(() => {
    if (!numeroEmpleado) return
    let activo = true
    void supabase.from("employees").select("nombre, fecha_ingreso, reclutador_id").eq("numero", numeroEmpleado).maybeSingle()
      .then(({ data, error }) => {
        if (error) console.error("No se pudo cargar el empleado:", error)
        if (activo) setEmpleado(data ?? null)
      })
    return () => { activo = false }
  }, [numeroEmpleado])

  if (empleado === undefined) return <Skeleton className="h-28 w-full" aria-label="Cargando empleado" />

  if (!empleado) {
    return (
      <EmptyState
        icon={<ClipboardList className="size-6 text-muted-foreground" aria-hidden="true" />}
        title="Empleado no encontrado"
        description="Abre el perfil de puesto desde el menú de un empleado en Plantilla."
      />
    )
  }

  const reclutador = empleado.reclutador_id ? reclutadores?.find(r => r.id === empleado.reclutador_id) : null

  return (
    <Card>
      <CardContent className="p-(--card-padding)">
        <dl className="grid gap-4 sm:grid-cols-3">
          <RecordField label="Empleado">{nombrePropio(empleado.nombre)}</RecordField>
          <RecordField label="Fecha de ingreso">{empleado.fecha_ingreso ? formatDiaCompleto(empleado.fecha_ingreso) : null}</RecordField>
          <RecordField label="Reclutador">
            {!empleado.reclutador_id ? "Sin asignar" : reclutadores === null ? "Cargando…" : reclutador ? nombrePropio(reclutador.nombre) : "Sin asignar"}
          </RecordField>
        </dl>
      </CardContent>
    </Card>
  )
}
