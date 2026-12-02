"use client"

import { nombrePropio } from "@/lib/texto/nombre-propio"
import { useEffect, useState } from "react"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { AlarmClock, CalendarClock, FilePenLine, Fingerprint, HeartPulse, ShieldAlert } from "lucide-react"
import { SectionNavLayout, type SectionNavItem } from "@/components/ui/section-nav-layout"
import { AccidentesEmpleado } from "@/components/content/accidentes-empleado"
import { ActasSeguimientoPage } from "@/components/content/actas-seguimiento-page"
import { IncidenciasPage } from "@/components/content/incidencias-page"
import { RegistrosPorDiaPage } from "@/components/content/registros-por-dia-page"
import type { EmpleadoIdentidad, RegistrosSeccion } from "@/components/content/plantilla-paths"
import { useRole } from "@/lib/hooks/useRole"
import { supabase } from "@/lib/supabase/client"
import Dashboard from "@/components/Dashboard"
import {
  INCUMPLIMIENTOS_CONFIG, OMISIONES_MARCAJE_CONFIG, RETARDOS_CONFIG,
} from "@/lib/plantilla/registros-por-dia"

/** Mismos nombres e íconos que las acciones del empleado en /plantilla. */
const SECCIONES: readonly SectionNavItem<RegistrosSeccion>[] = [
  { id: "incidencias", label: "Incidencias", icon: CalendarClock },
  { id: "actas", label: "Actas administrativas", icon: FilePenLine },
  { id: "incumplimientos", label: "Incumplimiento", icon: ShieldAlert },
  { id: "retardos", label: "Retardos", icon: AlarmClock },
  { id: "omisiones", label: "Omisión de marcajes", icon: Fingerprint },
  // Solo para canViewEmployeeAccidents: trae datos médicos.
  { id: "accidentes", label: "Accidentes", icon: HeartPulse },
]

function Seccion({ seccion, numeroEmpleado }: {
  seccion: RegistrosSeccion
  numeroEmpleado: string
}) {
  switch (seccion) {
    case "incidencias": return <IncidenciasPage numeroEmpleado={numeroEmpleado} />
    case "actas": return <ActasSeguimientoPage numeroEmpleado={numeroEmpleado} />
    case "incumplimientos": return <RegistrosPorDiaPage config={INCUMPLIMIENTOS_CONFIG} numeroEmpleado={numeroEmpleado} />
    case "retardos": return <RegistrosPorDiaPage config={RETARDOS_CONFIG} numeroEmpleado={numeroEmpleado} />
    case "omisiones": return <RegistrosPorDiaPage config={OMISIONES_MARCAJE_CONFIG} numeroEmpleado={numeroEmpleado} />
    case "accidentes": return <AccidentesEmpleado numeroEmpleado={numeroEmpleado} />
  }
}

/**
 * Registros de un empleado en una sola página: navegación interna por apartado y cada
 * apartado con su propia captura. El apartado vive en la URL (?seccion=) para que
 * recargar, compartir o volver atrás mantengan el mismo.
 */
export function EmpleadoRegistrosPage({ numeroEmpleado, seccionInicial, headerTitleHref, headerTitleHrefLabel, headerTitleBack }: {
  numeroEmpleado: string
  seccionInicial: RegistrosSeccion
  headerTitleHref: string
  headerTitleHrefLabel: string
  /** Llegada desde Plantilla: el título regresa con historial, como en la Matriz de capacitación. */
  headerTitleBack: boolean
}) {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const { canViewEmployeeAccidents } = useRole()
  const [identidad, setIdentidad] = useState<EmpleadoIdentidad | null>(null)

  useEffect(() => {
    let active = true
    const loadIdentity = async () => {
      const employee = await supabase.from("employees").select("nombre,puesto").eq("numero", numeroEmpleado).maybeSingle()
      if (!active) return
      if (employee.data) {
        setIdentidad({ nombre: employee.data.nombre, puesto: employee.data.puesto ?? null })
        return
      }
      const recentHire = await supabase.from("nuevo_ingreso").select("nombre,puesto").eq("numero", numeroEmpleado).limit(1)
      if (active) setIdentidad(recentHire.data?.[0] ? {
        nombre: recentHire.data[0].nombre,
        puesto: recentHire.data[0].puesto ?? null,
      } : null)
    }
    void loadIdentity()
    return () => { active = false }
  }, [numeroEmpleado])

  const secciones = SECCIONES.filter(item => item.id !== "accidentes" || canViewEmployeeAccidents)
  const [elegida, setSeccion] = useState(seccionInicial)
  // Un apartado que el rol no puede ver (p. ej. un enlace con ?seccion=accidentes) cae en el primero.
  const seccion = secciones.some(item => item.id === elegida) ? elegida : secciones[0].id

  const cambiar = (next: RegistrosSeccion) => {
    setSeccion(next)
    const query = new URLSearchParams(searchParams.toString())
    query.set("seccion", next)
    router.replace(`${pathname}?${query}`, { scroll: false })
  }

  const headerTitle = identidad ? `${numeroEmpleado} · ${nombrePropio(identidad.nombre)}` : `#${numeroEmpleado}`

  return (
    <Dashboard
      headerTitle={headerTitle}
      headerTitleHref={headerTitleHref}
      headerTitleHrefLabel={headerTitleHrefLabel}
      headerTitleBack={headerTitleBack}
      content={
        <SectionNavLayout label="Registros del empleado" items={secciones} value={seccion} onValueChange={cambiar}>
          <Seccion key={`${numeroEmpleado}-${seccion}`} seccion={seccion} numeroEmpleado={numeroEmpleado} />
        </SectionNavLayout>
      }
    />
  )
}
