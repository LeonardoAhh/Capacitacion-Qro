export const WORKSPACE_SELECTION_PATH = "/workspace"
export const TRAINING_WORKSPACE_PATH = "/kanban"
export const SAFETY_HOME_PATH = "/ehs"
/** Espacio de Seguridad e Higiene: se registra en SAFETY_ROUTES (lib/constants/roles). */
export const OCCUPATIONAL_HEALTH_PATH = "/salud-ocupacional"
/** Indicadores de Seguridad e Higiene: cuelga de /ehs, así pertenece a ese espacio. */
export const SAFETY_INDICATORS_PATH = "/ehs/indicadores"
/** Captura de fotos en el recorrido (celular); se registra en SAFETY_ROUTES (lib/constants/roles). */
export const SAFETY_WALK_CAPTURE_PATH = "/recorrido"
/** Safe Walk abierto en Fotos del recorrido (la bandeja que se clasifica en la PC). */
export const SAFETY_INBOX_PATH = `${SAFETY_HOME_PATH}?seccion=fotos`
/** Reportes semanales en PDF de Seguridad e Higiene. */
export const SAFETY_REPORTS_PATH = "/ehs/reportes"
/** Administración de lockers, tallas y stock de uniformes (Seguridad e Higiene). */
export const SAFETY_LOCKERS_PATH = "/ehs/lockers"
