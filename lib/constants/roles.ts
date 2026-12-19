import type { WorkspaceId } from "@/lib/navigation"
import { HR_DASHBOARD_PATH, HR_EMPLOYEES_PATH, HR_HOME_PATH, HR_LOCKERS_PATH, OCCUPATIONAL_HEALTH_PATH, PLANTILLA_PATH, RECRUITMENT_HOME_PATH, RECRUITMENT_TRANSPORT_PATH, SAFETY_HOME_PATH, SAFETY_WALK_CAPTURE_PATH, TRAINING_WORKSPACE_PATH } from "@/lib/workspace-paths"
import { DESEMPENO } from "@/lib/desempeno/presentation"

/**
 * Roles y permisos: única fuente de verdad en la app.
 * Debe coincidir con la base de datos (profiles_role_check, get_my_role(),
 * puede_capturar_plantilla(), puede_gestionar_seguridad()). Sin React: lo usan
 * también las rutas del servidor.
 */
export const APP_ROLES = ["dev", "analista", "analista_rys", "admin", "auxiliar", "ehs", "evaluador"] as const
export type AppRole = (typeof APP_ROLES)[number]

export interface RolePolicy {
  label: string
  /** Espacios de trabajo que puede abrir (el primero es su inicio); vacío = va a su `home` fijo. */
  workspaces: readonly WorkspaceId[]
  /**
   * Rutas permitidas. "/ruta" es exacta y "/ruta/*" incluye la ruta y lo que
   * cuelga de ella. Sin lista, todas las de sus espacios de trabajo.
   */
  routes?: readonly string[]
  /** Inicio fijo; si no hay, el de cada espacio de trabajo. */
  home?: string
  /** Crear y editar en Capacitación (catálogos, empleados, importaciones…). */
  canEdit: boolean
  /** Ve Capacitación sin poder editar: muestra el aviso de solo lectura. */
  readOnly: boolean
  canEvaluate: boolean
  /** Captura en Incidencias, Actas, Incumplimiento y Retardos de cada empleado. */
  canCapturePlantilla: boolean
  /** Crea, edita y borra hallazgos de Seguridad e Higiene y su evidencia. */
  canManageSafety: boolean
  /** Consulta y opera Lockers y Uniformes (tallas, stock, entregas con firma). */
  canManageLockers: boolean
  /** Ve las evaluaciones de toda la empresa y la captura tardía. */
  supervisesEvaluations: boolean
  /** En /plantilla solo ve la pestaña de empleados. */
  employeesOnly: boolean
  /** Ve, sin editar, los accidentes de cada empleado en sus Registros (datos médicos). */
  canViewEmployeeAccidents: boolean
}

const SAFETY = ["safety"] as const

export const ROLE_POLICIES: Record<AppRole, RolePolicy> = {
  // Acceso completo a todos los espacios.
  dev: {
    label: "Desarrollador", workspaces: ["hr", "training", "safety", "recruitment"],
    canEdit: true, readOnly: false, canEvaluate: true, canCapturePlantilla: true,
    canManageSafety: true, canManageLockers: true, supervisesEvaluations: true, employeesOnly: false, canViewEmployeeAccidents: true,
  },
  // Solo Capacitación, sin herramientas privadas de dev (Catálogos y Asignaciones).
  analista: {
    label: "Analista Capacitación", workspaces: ["training"],
    canEdit: true, readOnly: false, canEvaluate: true, canCapturePlantilla: true,
    canManageSafety: false, canManageLockers: false, supervisesEvaluations: true, employeesOnly: false, canViewEmployeeAccidents: true,
  },
  // Solo Reclutamiento (Candidatos, Kanban, Rutas, Vacantes y Perfil ILUO).
  analista_rys: {
    label: "Analista RYS", workspaces: ["recruitment"],
    canEdit: false, readOnly: false, canEvaluate: false, canCapturePlantilla: false,
    canManageSafety: false, canManageLockers: false, supervisesEvaluations: false, employeesOnly: false, canViewEmployeeAccidents: false,
  },
  // Los mismos poderes que dev (todos los espacios y edición completa).
  admin: {
    label: "Administrador", workspaces: ["hr", "training", "safety", "recruitment"],
    canEdit: true, readOnly: false, canEvaluate: true, canCapturePlantilla: true,
    canManageSafety: true, canManageLockers: true, supervisesEvaluations: true, employeesOnly: false, canViewEmployeeAccidents: true,
  },
  auxiliar: {
    label: "Auxiliar", workspaces: ["hr"], home: HR_EMPLOYEES_PATH,
    routes: [HR_EMPLOYEES_PATH, `${PLANTILLA_PATH}/empleado/*`, HR_LOCKERS_PATH, `${HR_LOCKERS_PATH}/*`],
    canEdit: false, readOnly: true, canEvaluate: false, canCapturePlantilla: true,
    canManageSafety: false, canManageLockers: true, supervisesEvaluations: false, employeesOnly: true, canViewEmployeeAccidents: false,
  },
  ehs: {
    label: "EHS", workspaces: SAFETY,
    canEdit: false, readOnly: false, canEvaluate: false, canCapturePlantilla: false,
    canManageSafety: true, canManageLockers: false, supervisesEvaluations: false, employeesOnly: false, canViewEmployeeAccidents: false,
  },
  evaluador: {
    label: "Evaluador", workspaces: [], home: DESEMPENO.routes.home,
    routes: [DESEMPENO.routes.home, `${DESEMPENO.routes.pending}/*`],
    canEdit: false, readOnly: true, canEvaluate: true, canCapturePlantilla: false,
    canManageSafety: false, canManageLockers: false, supervisesEvaluations: false, employeesOnly: false, canViewEmployeeAccidents: false,
  },
}

/**
 * Rol desconocido o vacío: el más acotado (evaluador). Antes caía en admin, que era de
 * solo lectura; ahora admin tiene todos los permisos.
 */
export const FALLBACK_ROLE: AppRole = "evaluador"

export function toAppRole(value: unknown): AppRole {
  return APP_ROLES.includes(value as AppRole) ? value as AppRole : FALLBACK_ROLE
}

/** Rutas de Recursos Humanos, Seguridad e Higiene y Reclutamiento; el resto pertenece a Capacitación. */
const HR_ROUTES = [HR_HOME_PATH]
const SAFETY_ROUTES = [SAFETY_HOME_PATH, OCCUPATIONAL_HEALTH_PATH, SAFETY_WALK_CAPTURE_PATH]
const RECRUITMENT_ROUTES = [RECRUITMENT_HOME_PATH]

function matchesRoute(path: string, rule: string): boolean {
  if (!rule.endsWith("/*")) return path === rule
  const base = rule.slice(0, -2)
  return path === base || path.startsWith(`${base}/`)
}

export function workspaceForRoute(path: string): WorkspaceId {
  if (HR_ROUTES.some(route => matchesRoute(path, `${route}/*`))) return "hr"
  if (SAFETY_ROUTES.some(route => matchesRoute(path, `${route}/*`))) return "safety"
  if (RECRUITMENT_ROUTES.some(route => matchesRoute(path, `${route}/*`))) return "recruitment"
  return "training"
}

export function canAccessRoute(role: AppRole, path: string): boolean {
  const policy = ROLE_POLICIES[role]
  if (policy.routes) return policy.routes.some(rule => matchesRoute(path, rule))
  return policy.workspaces.includes(workspaceForRoute(path))
}

/** Pantalla de inicio del rol en un espacio de trabajo (o la suya fija). En móvil, Seguridad abre /recorrido. */
export function homeFor(
  role: AppRole,
  workspace: WorkspaceId = ROLE_POLICIES[role].workspaces[0] ?? "training",
  options?: { mobile?: boolean },
): string {
  const policy = ROLE_POLICIES[role]
  if (policy.home) return policy.home
  if (workspace === "hr") return HR_DASHBOARD_PATH
  if (workspace === "safety") {
    return options?.mobile && policy.canManageSafety ? SAFETY_WALK_CAPTURE_PATH : SAFETY_HOME_PATH
  }
  if (workspace === "recruitment") return RECRUITMENT_TRANSPORT_PATH
  return TRAINING_WORKSPACE_PATH
}

/** Roles que pueden abrir una ruta (p. ej. para filtrar destinatarios en el servidor). */
export function rolesWithRoute(path: string): AppRole[] {
  return APP_ROLES.filter(role => canAccessRoute(role, path))
}

type PermissionKey = { [K in keyof RolePolicy]-?: RolePolicy[K] extends boolean ? K : never }[keyof RolePolicy]

/** Roles con un permiso (p. ej. "canEdit"), para las validaciones del servidor. */
export function rolesWith(permission: PermissionKey): AppRole[] {
  return APP_ROLES.filter(role => ROLE_POLICIES[role][permission])
}
