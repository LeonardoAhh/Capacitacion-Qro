"use client"

import { useCallback, useState } from "react"
import { BookPlus, ClipboardPen, Download, FileSpreadsheet, FileUp, TrendingUp, UserPlus } from "lucide-react"
import { TapMenu } from "@/components/ui/tap-menu"
import { TourPopover, useFirstRunTour, type TourStep } from "@/components/ui/tour-popover"
import { CreateEmployeeDialog } from "@/components/content/create-employee-dialog"
import { IncidenciasWizardDialog } from "@/components/content/incidencias-wizard-dialog"
import { AsignarCursosDialog } from "@/components/content/asignar-cursos-dialog"
import { ReportesCapacitacion, type ReporteCapacitacion } from "@/components/content/reportes-capacitacion"
import { ReporteCategoriasDialog } from "@/components/content/reporte-categorias-dialog"
import { useNuevoIngreso, useRole, useUser } from "@/lib/hooks"
import { useProfile } from "@/lib/hooks/useProfile"
import { DESKTOP_QUERY, useMediaQuery } from "@/lib/hooks/useMediaQuery"
import type { WorkspaceId } from "@/lib/navigation"

type Dialogo = "nuevo-empleado" | "incidencias" | "asignar-cursos" | "reporte-categorias" | ReporteCapacitacion | null

const REPORTES: readonly ReporteCapacitacion[] = ["auditoria", "reporte", "formato-it"]

/** Con versión: al agregar acciones se sube para que la guía vuelva a salir una vez a todos. */
const GUIA_KEY = "acciones-rapidas-guia:v2"

/** Primer nombre con mayúscula inicial ("LEONARDO AHH" → "Leonardo"), o null sin nombre. */
function primerNombre(nombre: string | null | undefined): string | null {
  const palabra = nombre?.trim().split(/\s+/)[0]
  if (!palabra) return null
  return palabra.charAt(0).toLocaleUpperCase("es-MX") + palabra.slice(1).toLocaleLowerCase("es-MX")
}

/** Recorrido de primera vez: saludo y luego cada acción que la persona tiene, en palabras de todos los días. */
function pasosGuia({ nombre, nuevoEmpleado, incidencias, asignarCursos, reportes }: { nombre: string | null; nuevoEmpleado: boolean; incidencias: boolean; asignarCursos: boolean; reportes: boolean }): TourStep[] {
  return [
    {
      title: nombre ? `Hola, ${nombre}` : "Hola",
      description: "Este botón es nuevo. Con él registras cosas en un momento, desde cualquier página y sin perder lo que estabas viendo.",
    },
    ...(nuevoEmpleado ? [{
      title: "Nuevo empleado",
      description: "Para dar de alta a alguien que acaba de entrar. Puedes registrar a varios seguidos: la ventana sigue abierta hasta que tú la cierres.",
    }] : []),
    ...(incidencias ? [{
      title: "Incidencias",
      description: "Para anotar un acta, un retardo, una omisión o un incumplimiento. Escribe el número de la persona, elige qué pasó y guarda.",
    }] : []),
    ...(asignarCursos ? [{
      title: "Asignar cursos",
      description: "Para darle cursos a un puesto. Busca el puesto, marca todos los cursos que necesita y guárdalos de una vez.",
    }] : []),
    ...(reportes ? [{
      title: "Reportes",
      description: "Auditoría, Reporte y Formato IT de cursos, y el reporte de Categorías en PDF o Excel, desde donde estés.",
    }] : []),
  ]
}

/**
 * Acciones rápidas del header (solo escritorio): cada workspace tiene las suyas y cada una abre su
 * captura ahí mismo, sin salir de la página. Sin acciones para el rol, no se muestra el botón.
 * La primera vez, un recorrido corto anclado al botón explica cada acción.
 */
export function QuickActions({ workspace }: { workspace: WorkspaceId }) {
  const { canEdit, canCapturePlantilla, employeesOnly, canAccess } = useRole()
  const { saving, createRecord } = useNuevoIngreso()
  const [dialogo, setDialogo] = useState<Dialogo>(null)
  const [menuAbierto, setMenuAbierto] = useState(false)
  const cerrarDialogo = useCallback(() => setDialogo(null), [])
  const desktop = useMediaQuery(DESKTOP_QUERY)
  const { user } = useUser()
  const { profile } = useProfile(user?.id)

  const nuevoEmpleado = workspace === "training" && canEdit
  const incidencias = workspace === "training" && canCapturePlantilla
  const asignarCursos = workspace === "training" && canEdit
  // Los mismos que ven Cursos en Plantilla (el auxiliar solo ve empleados).
  const reportes = workspace === "training" && !employeesOnly
  const reporteCategorias = workspace === "training" && canAccess("/promociones")
  const guia = useFirstRunTour(GUIA_KEY, desktop && (nuevoEmpleado || incidencias || asignarCursos || reportes || reporteCategorias))
  if (!nuevoEmpleado && !incidencias && !asignarCursos && !reportes && !reporteCategorias) return null

  // Abrir el menú por cuenta propia también da la guía por vista.
  const cambiarMenu = (open: boolean) => {
    setMenuAbierto(open)
    if (open && guia.show) guia.done()
  }

  return (
    <div className="hidden md:flex">
      <TapMenu open={menuAbierto} onOpenChange={cambiarMenu}>
        <TourPopover open={guia.show} steps={pasosGuia({ nombre: primerNombre(profile?.displayName), nuevoEmpleado, incidencias, asignarCursos, reportes })} finishLabel="Probar"
          onSkip={guia.done} onFinish={() => cambiarMenu(true)}>
          <TapMenu.Trigger aria-label="Acciones rápidas" />
        </TourPopover>
        <TapMenu.Content>
          {nuevoEmpleado && (
            <TapMenu.Item icon={<UserPlus />} onSelect={() => setDialogo("nuevo-empleado")}>
              Nuevo empleado
            </TapMenu.Item>
          )}
          {incidencias && (
            <TapMenu.Item icon={<ClipboardPen />} onSelect={() => setDialogo("incidencias")}>
              Incidencias
            </TapMenu.Item>
          )}
          {asignarCursos && (
            <TapMenu.Item icon={<BookPlus />} onSelect={() => setDialogo("asignar-cursos")}>
              Asignar cursos
            </TapMenu.Item>
          )}
          {/* Sin fragmento: cada fila debe ser hija directa para entrar en cascada. */}
          {reportes && <TapMenu.Item icon={<FileSpreadsheet />} onSelect={() => setDialogo("auditoria")}>Auditoría</TapMenu.Item>}
          {reportes && <TapMenu.Item icon={<Download />} onSelect={() => setDialogo("reporte")}>Reporte</TapMenu.Item>}
          {reportes && <TapMenu.Item icon={<FileUp />} onSelect={() => setDialogo("formato-it")}>Formato IT</TapMenu.Item>}
          {reporteCategorias && <TapMenu.Item icon={<TrendingUp />} onSelect={() => setDialogo("reporte-categorias")}>Reporte de categorías</TapMenu.Item>}
        </TapMenu.Content>
      </TapMenu>

      {nuevoEmpleado && (
        <CreateEmployeeDialog
          open={dialogo === "nuevo-empleado"}
          saving={saving}
          onClose={() => setDialogo(null)}
          onCreate={async data => (await createRecord(data)).success}
        />
      )}

      {incidencias && <IncidenciasWizardDialog open={dialogo === "incidencias"} onClose={() => setDialogo(null)} />}
      {asignarCursos && <AsignarCursosDialog open={dialogo === "asignar-cursos"} onClose={() => setDialogo(null)} />}
      {reporteCategorias && <ReporteCategoriasDialog open={dialogo === "reporte-categorias"} onClose={() => setDialogo(null)} />}
      {reportes && <ReportesCapacitacion reporte={REPORTES.find(reporte => reporte === dialogo) ?? null} onClose={cerrarDialogo} />}
    </div>
  )
}
