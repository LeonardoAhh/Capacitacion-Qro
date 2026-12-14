"use client"

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react"
import { usePathname } from "next/navigation"
import { BookPlus, ClipboardPen, Download, FileSpreadsheet, FileUp, TrendingUp, UserPlus } from "lucide-react"
import { TapMenu } from "@/components/ui/tap-menu"
import { esCampoEditable, Kbd } from "@/components/ui/kbd"
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip"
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

type Accion = "nuevo-empleado" | "incidencias" | "asignar-cursos" | "reporte-categorias" | ReporteCapacitacion
type Dialogo = Accion | null

interface DefinicionAccion {
  id: Accion
  label: string
  icon: ReactNode
  /** Con el menú abierto, esta tecla elige la acción. */
  tecla: string
  grupo: "Capturar" | "Reportes"
  /** Rutas donde la acción es lo más probable: ahí sube al principio de su grupo. */
  rutas: readonly string[]
}

/** Todas las acciones, en su orden de siempre; cada rol ve solo las suyas. */
const ACCIONES: readonly DefinicionAccion[] = [
  { id: "nuevo-empleado", label: "Nuevo empleado", icon: <UserPlus />, tecla: "e", grupo: "Capturar", rutas: ["/plantilla"] },
  { id: "incidencias", label: "Incidencias", icon: <ClipboardPen />, tecla: "i", grupo: "Capturar", rutas: ["/plantilla"] },
  { id: "asignar-cursos", label: "Asignar cursos", icon: <BookPlus />, tecla: "c", grupo: "Capturar", rutas: ["/plantilla/puestos"] },
  { id: "auditoria", label: "Auditoría", icon: <FileSpreadsheet />, tecla: "a", grupo: "Reportes", rutas: ["/plantilla"] },
  { id: "reporte", label: "Reporte", icon: <Download />, tecla: "r", grupo: "Reportes", rutas: ["/plantilla"] },
  { id: "formato-it", label: "Formato IT", icon: <FileUp />, tecla: "f", grupo: "Reportes", rutas: ["/plantilla"] },
  { id: "reporte-categorias", label: "Reporte de categorías", icon: <TrendingUp />, tecla: "g", grupo: "Reportes", rutas: ["/promociones"] },
]

const ULTIMA_KEY = "acciones-rapidas-ultima"

function leerUltima(): Accion | null {
  try {
    const guardada = window.localStorage.getItem(ULTIMA_KEY)
    return ACCIONES.some(accion => accion.id === guardada) ? guardada as Accion : null
  } catch {
    return null
  }
}

/** La acción es de esta página: su ruta o una que cuelga de ella. */
const esDeLaPagina = (accion: DefinicionAccion, pathname: string) =>
  accion.rutas.some(ruta => pathname === ruta || pathname.startsWith(`${ruta}/`))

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
  const hayAcciones = nuevoEmpleado || incidencias || asignarCursos || reportes || reporteCategorias
  const guia = useFirstRunTour(GUIA_KEY, desktop && hayAcciones)

  // Atajo N: abre el menú si no se está escribiendo ni hay un modal abierto.
  const abrirConAtajo = useRef<() => void>(() => {})
  useEffect(() => {
    abrirConAtajo.current = () => {
      setMenuAbierto(true)
      if (guia.show) guia.done()
    }
  })
  useEffect(() => {
    if (!desktop || !hayAcciones) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.repeat || event.ctrlKey || event.metaKey || event.altKey || event.key.toLowerCase() !== "n") return
      if (esCampoEditable(event.target) || document.querySelector('[role="dialog"], [role="alertdialog"], [role="menu"]')) return
      event.preventDefault()
      abrirConAtajo.current()
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [desktop, hayAcciones])

  // Última acción usada: un punto discreto la marca en el menú. Se lee del navegador al abrir.
  const pathname = usePathname() ?? ""
  const [ultima, setUltima] = useState<Accion | null>(null)
  const [leida, setLeida] = useState(false)
  if (menuAbierto && !leida) {
    setLeida(true)
    setUltima(leerUltima())
  }

  if (!hayAcciones) return null

  const visible: Record<Accion, boolean> = {
    "nuevo-empleado": nuevoEmpleado,
    incidencias,
    "asignar-cursos": asignarCursos,
    auditoria: reportes,
    reporte: reportes,
    "formato-it": reportes,
    "reporte-categorias": reporteCategorias,
  }
  // Por grupo; dentro de cada uno, lo de esta página primero (el orden de siempre se conserva).
  // El grupo con algo de esta página va arriba.
  const grupos = (["Capturar", "Reportes"] as const)
    .map(grupo => {
      const acciones = ACCIONES.filter(accion => accion.grupo === grupo && visible[accion.id])
      const dePagina = acciones.filter(accion => esDeLaPagina(accion, pathname))
      return { grupo, acciones: [...dePagina, ...acciones.filter(accion => !dePagina.includes(accion))], relevante: dePagina.length > 0 }
    })
    .filter(({ acciones }) => acciones.length > 0)
    .sort((a, b) => Number(b.relevante) - Number(a.relevante))

  const elegir = (id: Accion) => {
    setDialogo(id)
    setUltima(id)
    try { window.localStorage.setItem(ULTIMA_KEY, id) } catch { /* sin almacenamiento */ }
  }

  // Abrir el menú por cuenta propia también da la guía por vista.
  const cambiarMenu = (open: boolean) => {
    setMenuAbierto(open)
    if (!open) setLeida(false)
    if (open && guia.show) guia.done()
  }

  return (
    <div className="hidden md:flex">
      <TapMenu open={menuAbierto} onOpenChange={cambiarMenu}>
        <TourPopover open={guia.show} steps={pasosGuia({ nombre: primerNombre(profile?.displayName), nuevoEmpleado, incidencias, asignarCursos, reportes })} finishLabel="Probar"
          onSkip={guia.done} onFinish={() => cambiarMenu(true)}>
          <TooltipProvider delayDuration={300}>
            <Tooltip>
              <TooltipTrigger asChild>
                <TapMenu.Trigger size="icon-sm-label" aria-label="Acciones rápidas" aria-keyshortcuts="N"><span>Acciones</span></TapMenu.Trigger>
              </TooltipTrigger>
              <TooltipContent side="bottom" className="flex items-center gap-2">Acciones rápidas<Kbd>N</Kbd></TooltipContent>
            </Tooltip>
          </TooltipProvider>
        </TourPopover>
        <TapMenu.Content>
          {/* Sin fragmentos: rótulos y filas deben ser hijos directos para entrar en cascada. */}
          {grupos.flatMap(({ grupo, acciones }) => [
            <TapMenu.Heading key={grupo}>{grupo}</TapMenu.Heading>,
            ...acciones.map(accion => (
              <TapMenu.Item key={accion.id} icon={accion.icon} shortcut={accion.tecla} recent={accion.id === ultima}
                onSelect={() => elegir(accion.id)}>
                {accion.label}
              </TapMenu.Item>
            )),
          ])}
        </TapMenu.Content>
      </TapMenu>

      {nuevoEmpleado && (
        <CreateEmployeeDialog
          open={dialogo === "nuevo-empleado"}
          saving={saving}
          onClose={() => setDialogo(null)}
          onCreate={async (data, transporte, tallas) => (await createRecord(data, transporte, tallas)).success}
        />
      )}

      {incidencias && <IncidenciasWizardDialog open={dialogo === "incidencias"} onClose={() => setDialogo(null)} />}
      {asignarCursos && <AsignarCursosDialog open={dialogo === "asignar-cursos"} onClose={() => setDialogo(null)} />}
      {reporteCategorias && <ReporteCategoriasDialog open={dialogo === "reporte-categorias"} onClose={() => setDialogo(null)} />}
      {reportes && <ReportesCapacitacion reporte={REPORTES.find(reporte => reporte === dialogo) ?? null} onClose={cerrarDialogo} />}
    </div>
  )
}
