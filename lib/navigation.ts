/**
 * Single source of truth for app navigation.
 *
 * Consumed by components/sidebar.tsx (menu tree) and components/header.tsx
 * (page titles). Add new routes here once — every consumer updates itself.
 */
import type { LucideIcon } from "lucide-react"
import { OCCUPATIONAL_HEALTH_PATH, RECRUITMENT_ACTIVITIES_PATH, RECRUITMENT_CANDIDATES_PATH, RECRUITMENT_DEPARTURE_REASONS_PATH, RECRUITMENT_LEAVE_PATH, RECRUITMENT_METRICS_PATH, RECRUITMENT_PAY_SCALE_PATH, RECRUITMENT_PROFILE_PATH, RECRUITMENT_REPORT_COMPARISON_PATH, RECRUITMENT_REPORT_PATH, RECRUITMENT_TRANSPORT_PATH, RECRUITMENT_VACANCIES_PATH, SAFETY_HOME_PATH, SAFETY_INDICATORS_PATH, SAFETY_LOCKERS_PATH, SAFETY_REPORTS_PATH, SAFETY_WALK_CAPTURE_PATH, TRAINING_WORKSPACE_PATH } from "@/lib/workspace-paths"
import { DESEMPENO } from "@/lib/desempeno/presentation"
import { FORMATO_TE_PATH } from "@/lib/formato-te"
import {
  BadgeCheck,
  Bus,
  Camera,
  Cake,
  ChartColumn,
  ChartNoAxesCombined,
  CalendarDays,
  CalendarOff,
  ClipboardList,
  BadgeDollarSign,
  UserMinus,
  UserSearch,
  ClipboardPenLine,
  FileClock,
  FileSearch,
  FileText,
  NotebookText,
  HeartPulse,
  LayoutDashboard,
  Printer,
  Shirt,
  SquareKanban,
  SquarePen,
  Tags,
  Target,
  UsersRound,
} from "lucide-react"

export { SAFETY_HOME_PATH } from "@/lib/workspace-paths"

export interface NavLeaf {
  label: string
  href: string
  icon: LucideIcon
  /** Si se define, solo aparece en esta sección para estos roles (evita duplicar rutas de otro espacio). */
  onlyRoles?: readonly string[]
}

export interface NavSection {
  label: string
  items: NavLeaf[]
  /** Con título colapsable; sin él, las rutas van sueltas al inicio del menú. */
  collapsible?: boolean
}

export type WorkspaceId = "training" | "safety" | "recruitment" | "lab"

export const WORKSPACE_OPTIONS: ReadonlyArray<{ id: WorkspaceId; label: string }> = [
  { id: "training", label: "Capacitación" },
  { id: "safety", label: "Seguridad e Higiene" },
  { id: "recruitment", label: "Reclutamiento" },
  { id: "lab", label: "Laboratorio" },
]

export const WORKSPACE_STORAGE_KEY = "workspace-active"

export const HOME_PATH = "/inicio"
export const LOGIN_PATH = "/login"
export const ASSIGNMENTS_PATH = "/asignaciones"
export const CATALOGOS_PATH = "/catalogos"
export const MOBILE_NAV_ID = "workspace-mobile-navigation"
export const DESKTOP_NAV_ID = "workspace-desktop-navigation"
export const MAIN_CONTENT_ID = "main-content"

export const SIDEBAR_COLLAPSED_KEY = "workspace-sidebar-collapsed"
/** Atributo de <html> con la barra oculta: el CSS lo usa mientras React no ha leído la preferencia. */
export const SIDEBAR_COLLAPSED_ATTR = "data-sidebar-collapsed"
/** En pantallas hasta 1024px la barra inicia oculta si el usuario no guardó preferencia manual. */
export const SIDEBAR_COMPACT_MEDIA = "(max-width: 1024px)"
/** Se ejecuta antes de hidratar para que la barra no aparezca abierta y luego se cierre. */
export const SIDEBAR_BOOTSTRAP_SCRIPT = `try{var v=localStorage.getItem(${JSON.stringify(SIDEBAR_COLLAPSED_KEY)});if(v==="true"||(v===null&&window.matchMedia(${JSON.stringify(SIDEBAR_COMPACT_MEDIA)}).matches))document.documentElement.setAttribute(${JSON.stringify(SIDEBAR_COLLAPSED_ATTR)},"true")}catch(e){}`

// El menú respeta el orden de las secciones; dentro de cada grupo colapsable las
// rutas se ordenan alfabéticamente al mostrarse. Cada rol ve las rutas que puede
// abrir (lib/constants/roles); un grupo sin rutas visibles no se muestra.
export const NAV_SECTIONS: NavSection[] = [
  {
    label: "Inicio",
    items: [
      { label: "Inicio", href: HOME_PATH, icon: LayoutDashboard },
      { label: "Kanban", href: TRAINING_WORKSPACE_PATH, icon: SquareKanban },
    ],
  },
  {
    label: "Desempeño",
    collapsible: true,
    items: [
      { label: DESEMPENO.pages.evaluation.title, href: DESEMPENO.routes.home, icon: SquarePen },
      { label: DESEMPENO.pages.pending.title, href: DESEMPENO.routes.pending, icon: ClipboardList },
      { label: DESEMPENO.pages.objectives.title, href: DESEMPENO.routes.objectives, icon: Target },
      { label: "Cumplimiento", href: "/cumplimiento", icon: BadgeCheck },
    ],
  },
  {
    label: "Capacitación",
    collapsible: true,
    items: [
      { label: "Plantilla", href: "/plantilla", icon: UsersRound },
      { label: "Lockers y Uniformes", href: SAFETY_LOCKERS_PATH, icon: Shirt, onlyRoles: ["auxiliar"] },
      { label: "Categorías", href: "/promociones", icon: Tags },
      { label: "Exámenes", href: "/examenes", icon: ClipboardPenLine },
      { label: "DNC", href: "/dnc", icon: FileSearch },
      { label: "Plan Anual", href: "/plan-anual", icon: CalendarDays },
    ],
  },
  {
    label: "Motivacional",
    collapsible: true,
    items: [
      { label: "Cumpleaños", href: "/cumpleanos", icon: Cake },
    ],
  },
  {
    label: "Herramientas",
    collapsible: true,
    items: [
      { label: "Formato TE", href: FORMATO_TE_PATH, icon: FileClock },
      { label: "Formatos", href: "/formatos", icon: Printer },
    ],
  },
]

export const SAFETY_NAV_SECTIONS: NavSection[] = [
  {
    label: "Safe Walk",
    items: [
      { label: "Safe Walk", href: SAFETY_HOME_PATH, icon: LayoutDashboard },
      { label: "Recorrido", href: SAFETY_WALK_CAPTURE_PATH, icon: Camera },
      { label: "Salud Ocupacional", href: OCCUPATIONAL_HEALTH_PATH, icon: HeartPulse },
      { label: "Indicadores", href: SAFETY_INDICATORS_PATH, icon: ChartColumn },
      { label: "Lockers y Uniformes", href: SAFETY_LOCKERS_PATH, icon: Shirt },
      { label: "Reportes", href: SAFETY_REPORTS_PATH, icon: FileText },
    ],
  },
]

export const RECRUITMENT_NAV_SECTIONS: NavSection[] = [
  {
    label: "Reclutamiento",
    items: [
      { label: "Candidatos", href: RECRUITMENT_CANDIDATES_PATH, icon: UserSearch },
      { label: "Indicadores", href: RECRUITMENT_METRICS_PATH, icon: ChartNoAxesCombined },
      { label: "Kanban", href: RECRUITMENT_ACTIVITIES_PATH, icon: SquareKanban },
      { label: "Motivos de baja", href: RECRUITMENT_DEPARTURE_REASONS_PATH, icon: UserMinus },
      { label: "Reporte diario", href: RECRUITMENT_REPORT_PATH, icon: NotebookText },
      { label: "Rutas", href: RECRUITMENT_TRANSPORT_PATH, icon: Bus },
      { label: "Tabulador", href: RECRUITMENT_PAY_SCALE_PATH, icon: BadgeDollarSign },
      { label: "Vacaciones y permisos", href: RECRUITMENT_LEAVE_PATH, icon: CalendarOff },
      { label: "Vacantes", href: RECRUITMENT_VACANCIES_PATH, icon: ClipboardList },
    ],
  },
]

// Laboratorio prueba la barra superior con el menú real de Capacitación (mismas rutas y permisos).
// Su página propia (/laboratorio) se abre al cambiar de espacio; no va en el menú.
export const LAB_NAV_SECTIONS: NavSection[] = NAV_SECTIONS

const WORKSPACE_NAV: Record<WorkspaceId, NavSection[]> = {
  training: NAV_SECTIONS,
  safety: SAFETY_NAV_SECTIONS,
  recruitment: RECRUITMENT_NAV_SECTIONS,
  lab: LAB_NAV_SECTIONS,
}

export function getWorkspaceNavSections(workspace: WorkspaceId): NavSection[] {
  return WORKSPACE_NAV[workspace]
}

/**
 * Routes that live outside the sidebar menu (public pages, standalone tools)
 * but still need a display title in the header.
 */
const ROUTE_LABEL_OVERRIDES: Record<string, string> = {
  [SAFETY_HOME_PATH]: "Safe Walk",
  [OCCUPATIONAL_HEALTH_PATH]: "Salud Ocupacional",
  [SAFETY_INDICATORS_PATH]: "Indicadores",
  [SAFETY_LOCKERS_PATH]: "Lockers y Uniformes",
  [SAFETY_REPORTS_PATH]: "Reportes",
  [SAFETY_WALK_CAPTURE_PATH]: "Recorrido",
  [RECRUITMENT_TRANSPORT_PATH]: "Rutas",
  [RECRUITMENT_LEAVE_PATH]: "Vacaciones y permisos",
  [RECRUITMENT_ACTIVITIES_PATH]: "Kanban",
  [RECRUITMENT_CANDIDATES_PATH]: "Candidatos",
  [RECRUITMENT_VACANCIES_PATH]: "Vacantes",
  [RECRUITMENT_PAY_SCALE_PATH]: "Tabulador",
  [RECRUITMENT_DEPARTURE_REASONS_PATH]: "Motivos de baja",
  [RECRUITMENT_PROFILE_PATH]: "Perfil",
  [RECRUITMENT_METRICS_PATH]: "Indicadores del reclutador",
  [RECRUITMENT_REPORT_PATH]: "Reporte diario",
  [RECRUITMENT_REPORT_COMPARISON_PATH]: "Comparativa de reportes",
  "/dnc": "Reporte de identificación y detección de necesidades de formación",
  "/plan-anual": "Plan Anual",
  "/promociones": "Categorías",
  "/promociones/reglas": "Reglas de promoción",
  "/asignaciones": "Asignaciones de evaluación",
  "/catalogos": "Catálogos de la organización",
  "/perfil-puesto": "Perfil de Puesto",
  "/desempeno": "Evaluación de Desempeño",
  "/cumplimiento": "Cumplimiento de Evaluaciones",
  [DESEMPENO.routes.pending]: DESEMPENO.pages.pending.title,
  [DESEMPENO.routes.objectives]: DESEMPENO.pages.objectives.title,
  [DESEMPENO.routes.late]: "Captura tardía",
}

const EXTRA_ROUTE_LABELS: Record<string, string> = {
  "/guia-evaluador": "Guía Evaluador",
}

const ROUTE_PREFIX_LABELS = [
  { prefix: "/plantilla/empleado/", label: "Registros del empleado" },
  { prefix: "/plan-anual/cursos-fijos/", label: "Cursos fijos" },
  { prefix: "/plan-anual/importar-dnc/", label: "Importar DNC" },
]

/** True when `pathname` is `href` itself or anywhere below it. */
export function isActiveRoute(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`)
}

/** Longest matching leaf inside a section, or undefined. */
export function findActiveLeaf(
  items: NavLeaf[] | undefined,
  pathname: string,
): NavLeaf | undefined {
  return items
    ?.filter((leaf) => isActiveRoute(pathname, leaf.href))
    .sort((a, b) => b.href.length - a.href.length)[0]
}

/**
 * Resolve the canonical header title from explicit route labels before
 * falling back to the shared sidebar navigation labels.
 */
export function getRouteLabel(pathname: string): string {
  if (ROUTE_LABEL_OVERRIDES[pathname]) return ROUTE_LABEL_OVERRIDES[pathname]
  if (EXTRA_ROUTE_LABELS[pathname]) return EXTRA_ROUTE_LABELS[pathname]

  const specificPrefix = ROUTE_PREFIX_LABELS.find(({ prefix }) => pathname.startsWith(prefix))
  if (specificPrefix) return specificPrefix.label

  const leaves = NAV_SECTIONS.flatMap((section) => section.items)

  const exact = leaves.find((leaf) => leaf.href === pathname)
  if (exact) return exact.label

  const prefixed = leaves
    .filter((leaf) => pathname.startsWith(`${leaf.href}/`))
    .sort((a, b) => b.href.length - a.href.length)[0]
  if (prefixed) return prefixed.label

  return ""
}
