import { ROLE_POLICIES, type AppRole } from "@/lib/constants/roles"
import { ASSIGNMENTS_PATH, getRouteLabel, getWorkspaceNavSections, WORKSPACE_OPTIONS } from "@/lib/navigation"
import { recuperarGuiaRelevante, SECCIONES_GUIA } from "./guia-indexada"
import { CUMPLIMIENTO_PATH, DNC_PATH, EXAMENES_PATH, HR_BIRTHDAYS_PATH, HR_DASHBOARD_PATH, HR_EMPLOYEES_PATH, PLANTILLA_PATH, PLAN_ANUAL_PATH, PROMOCIONES_PATH } from "@/lib/workspace-paths"
import { DESEMPENO } from "@/lib/desempeno/presentation"
import { APP_TIME_ZONE } from "@/lib/constants/company"
import type { PreferenciasAsistente } from "./preferencias"

// En desarrollo, una ruta del menú sin sección en la guía se avisa en la consola del servidor: así
// un módulo nuevo no llega sin que el asistente sepa de él.
if (process.env.NODE_ENV !== "production") {
  const rutas = WORKSPACE_OPTIONS.map(o => o.id)
    .flatMap(espacio => getWorkspaceNavSections(espacio).flatMap(seccion => seccion.items.map(item => item.href.split("?")[0])))
  const sinGuia = [...new Set(rutas)].filter(ruta => !SECCIONES_GUIA.some(seccion => seccion.rutas.some(r => ruta === r || ruta.startsWith(`${r}/`))))
  if (sinGuia.length) console.warn(`[asistente] Rutas del menú sin sección en la guía (lib/asistente/guia-indexada.ts): ${sinGuia.join(", ")}`)
}

export type ModoAsistente = "rapido" | "equilibrado" | "profundo"

export interface AsistenteAccion {
  label: string
  href: string
}

export interface AsistenteSerieGrafica {
  label: string
  value: number
}

export interface AsistenteGrafica {
  title: string
  unit?: string
  target?: number
  max?: number
  items: AsistenteSerieGrafica[]
}

export type TipoExportacionAsistente =
  | "pendientes_curso"
  | "contratos_prueba"
  | "cumplimiento_capacitacion"
  | "hallazgos_seguridad"
  | "hallazgos_sin_evidencia"
  | "evaluaciones_pendientes"
  | "cumplimiento_evaluaciones"
  | "compromisos_desempeno"
  | "elegibles_promocion"
  | "grupos_curso"
  | "reporte_mensual_capacitacion"
  | "directorio_plantilla"
  /** Reportes oficiales de Reports (/ehs/reportes): el mismo PDF, armado en el navegador. */
  | "safe_walk_oficial"
  | "accidentes_oficial"
  /** Reportes de Capacitación de las acciones rápidas: mismo archivo, armado en el navegador. */
  | "auditoria_curso"
  | "formato_it"
  | "reporte_capacitacion"
  | "reporte_categorias"

/** Tipo de incidencia que el asistente puede proponer registrar. */
export type TipoIncidenciaAsistente = "retardo" | "omision" | "incumplimiento"

/**
 * Registro propuesto por el asistente: nada se guarda hasta que la persona pulsa Confirmar en su
 * tarjeta. `valores` es el total del día que quedará; `anterior`, lo que ya había (o null).
 */
export interface AsistenteConfirmacion {
  id: string
  tipo: TipoIncidenciaAsistente
  numero: string
  nombre: string
  fecha: string
  valores: { cantidad: number; minutos: number; tipos?: string[] }
  anterior: { cantidad: number; minutos: number; tipos?: string[] } | null
}

/** Tarjeta de Kanban propuesta por el asistente: se crea solo al pulsar Confirmar. */
export interface AsistenteRecordatorio {
  id: string
  tipo: "actividad" | "recordatorio"
  titulo: string
  descripcion: string
  fecha_limite: string | null
  prioridad: "alta" | "media" | "baja"
  responsable_id: string
  responsable_nombre: string
}

/** Locker propuesto por el asistente: se asigna solo al pulsar Confirmar (misma función que la página). */
export interface AsistenteLocker {
  id: string
  employee_id: string
  numero_empleado: string | null
  nombre: string
  departamento: string | null
  locker: string
  /** Locker que tenía antes (se libera al confirmar), o null. */
  anterior: string | null
}

/** Candidato propuesto por el asistente: se registra solo al pulsar Confirmar (misma validación que Nuevo candidato). */
export interface AsistenteCandidato {
  id: string
  datos: {
    nombre: string
    telefono: string
    email: string | null
    fuente: string
    departamento: string
    area: string
    puesto: string
    etapa: "entrevista"
    reclutador_id: string
    fecha_aplicacion: string
    fecha_cita: string
  }
  reclutador_nombre: string
}

/**
 * Ausencia propuesta por el asistente: solicitarla (cualquiera con acceso) o autorizar/rechazar una
 * pendiente (solo Desarrollador). Nada cambia hasta pulsar Confirmar.
 */
export interface AsistenteAusencia {
  id: string
  accion: "solicitar" | "autorizar" | "rechazar"
  tipo: "vacaciones" | "permiso"
  inicio: string
  fin: string
  /** Quién la pidió (al revisar) o null (la propia). */
  persona: string | null
  /** Vacaciones con menos días de anticipación de los que pide la política. */
  sin_anticipacion: boolean
}

/** Cambio de etapa de un candidato propuesto por el asistente: se aplica solo al pulsar Confirmar. */
export interface AsistenteEtapa {
  id: string
  candidato_id: string
  nombre: string
  puesto: string
  etapa_actual: string
  etapa: "entrevista" | "entrega_documentos" | "faltan_documentos" | "feedback_pendiente" | "rechazado" | "no_asistio"
  etapa_label: string
}

export interface AsistenteExportacion {
  id: string
  label: string
  format: "excel" | "pdf"
  report: TipoExportacionAsistente
  params: Record<string, string | number | boolean>
  rowsCount?: number
}

/** Cambio propuesto en una tarjeta Kanban existente: se aplica solo al pulsar Confirmar. */
export interface AsistenteMovimientoKanban {
  id: string
  tarjeta_id: string
  titulo: string
  estado?: "por_hacer" | "pendiente" | "en_progreso" | "concluido"
  prioridad?: "alta" | "media" | "baja"
  fecha_limite?: string
  resumen_cambios: string[]
}

/** Registro o actualización de un curso de empleado: se guarda solo al pulsar Confirmar. */
export interface AsistenteCursoEmpleado {
  id: string
  registro_id: string | null
  employee_id: string
  numero: string | null
  nombre: string
  course_id: string
  curso_nombre: string
  calificacion: number
  fecha: string
  calificacion_anterior: number | null
}

export interface WidgetsAsistente {
  actions?: AsistenteAccion[]
  autoNavigate?: string
  chart?: AsistenteGrafica
  exports?: AsistenteExportacion[]
  /** Preguntas breves de seguimiento al pie de la respuesta. */
  seguimientos?: string[]
  /** Registros propuestos que esperan Confirmar (retardo, omisión, incumplimiento). */
  confirmaciones?: AsistenteConfirmacion[]
  /** Tarjetas de Kanban propuestas que esperan Confirmar. */
  recordatorios?: AsistenteRecordatorio[]
  /** Actualizaciones propuestas sobre tarjetas Kanban existentes. */
  movimientosKanban?: AsistenteMovimientoKanban[]
  /** Cursos de empleados propuestos que esperan Confirmar. */
  cursosEmpleado?: AsistenteCursoEmpleado[]
  /** Lockers propuestos que esperan Confirmar. */
  lockers?: AsistenteLocker[]
  /** Candidatos propuestos que esperan Confirmar. */
  candidatos?: AsistenteCandidato[]
  /** Solicitudes o revisiones de ausencias que esperan Confirmar. */
  ausencias?: AsistenteAusencia[]
  /** Cambios de etapa de candidatos que esperan Confirmar. */
  etapas?: AsistenteEtapa[]
}

export interface AdjuntoImagenAsistente {
  /** Base64 sin prefijo data:... para Gemini inline_data. */
  data: string
  mimeType: "image/jpeg" | "image/png" | "image/webp"
  /** Vista previa local solo en memoria (no se guarda en localStorage). */
  preview?: string
  nombre?: string
}

export interface MensajeAsistente {
  id: string
  role: "user" | "assistant"
  content: string
  imagen?: { preview?: string; nombre?: string }
  stopped?: boolean
  widgets?: WidgetsAsistente
  steps?: string[]
  elapsedSec?: number
}

const SUGERENCIAS_POR_PREFIJO: { prefijo: string; preguntas: readonly string[] }[] = [
  {
    prefijo: HR_DASHBOARD_PATH,
    preguntas: [
      "¿Cómo va el cumplimiento general de capacitación?",
      "¿Qué departamento tiene más cursos pendientes?",
      "¿Cómo veo un indicador en pantalla completa?",
    ],
  },
  {
    prefijo: HR_EMPLOYEES_PATH,
    preguntas: [
      "¿Qué contratos a prueba vencen esta semana?",
      "¿Cómo registro una incidencia?",
      "¿Cómo doy de baja a un empleado?",
    ],
  },
  {
    prefijo: "/kanban",
    preguntas: [
      "¿Qué tarjetas activas tengo en Kanban?",
      "¿Cómo va el cumplimiento general de capacitación?",
      "¿Quién cumple años en los próximos 14 días?",
    ],
  },
  {
    prefijo: DESEMPENO.routes.objectives,
    preguntas: [
      "¿Cuántos puestos faltan con objetivos para 2027?",
      "¿Cómo aplico objetivos a niveles A/B/C?",
      "¿Qué pasa si un puesto hereda del año anterior?",
    ],
  },
  {
    prefijo: DESEMPENO.routes.home,
    preguntas: [
      "¿Por qué no aparece un evaluador en la lista?",
      "¿Cómo se calcula la calificación final?",
      "¿De dónde salen los objetivos de un empleado?",
    ],
  },
  {
    prefijo: DESEMPENO.routes.pending,
    preguntas: [
      "¿Qué diferencia hay entre Nuevo ingreso y Semestrales?",
      "¿Cómo cambio de departamento o de periodo?",
      "¿Qué significa Disponible en una evaluación?",
    ],
  },
  {
    prefijo: CUMPLIMIENTO_PATH,
    preguntas: [
      "¿Qué evaluadores van más atrasados?",
      "¿Qué físicos faltan por recibir?",
      "¿Qué es una entrega manual?",
    ],
  },
  {
    prefijo: PLANTILLA_PATH,
    preguntas: [
      "¿Cómo registro cursos a varias personas seguidas?",
      "¿Cómo edito o elimino un puesto?",
      "¿Cómo registro una incidencia?",
    ],
  },
  {
    prefijo: PROMOCIONES_PATH,
    preguntas: [
      "¿Quién es elegible para cambio de categoría?",
      "¿Cómo descargo el reporte de categorías?",
      "¿Dónde configuro las reglas de promoción?",
    ],
  },
  {
    prefijo: EXAMENES_PATH,
    preguntas: [
      "¿Cómo genero un examen de cambio de categoría?",
      "¿Cómo configuro preguntas por transición en Reglas?",
      "¿Dónde consulto la hoja de respuestas?",
    ],
  },
  {
    prefijo: DNC_PATH,
    preguntas: [
      "¿Cómo creo la DNC de un departamento?",
      "¿Cómo agrego una necesidad de formación?",
      "¿Cómo paso necesidades de DNC al Plan Anual?",
    ],
  },
  {
    prefijo: PLAN_ANUAL_PATH,
    preguntas: [
      "¿Cómo importo cursos desde DNC?",
      "¿Cómo configuro los cursos fijos del año?",
      "¿Cómo filtro el plan por mes o departamento?",
    ],
  },
  {
    prefijo: HR_BIRTHDAYS_PATH,
    preguntas: [
      "¿Cómo agrego un cumpleaños?",
      "¿Cómo envío varias felicitaciones a la vez?",
      "¿Por qué no puedo seleccionar a alguien?",
    ],
  },
  {
    prefijo: "/catalogos",
    preguntas: [
      "¿Cómo agrego un jefe a un departamento?",
      "¿Cómo creo un grupo de evaluadores?",
      "¿Qué significa Evalúa a todos los departamentos?",
    ],
  },
  {
    prefijo: ASSIGNMENTS_PATH,
    preguntas: [
      "¿Cómo asigno áreas completas a una cuenta?",
      "¿Cómo agrego a una persona suelta?",
      "¿Qué pasa si quito una asignación individual?",
    ],
  },
  {
    prefijo: "/ehs",
    preguntas: [
      "¿Cómo registro un hallazgo en Safe Walk?",
      "¿Cómo cierro un hallazgo con evidencia?",
      "¿Qué muestra el apartado de Indicators?",
    ],
  },
  {
    prefijo: "/recorrido",
    preguntas: [
      "¿Puedo capturar hallazgos sin conexión?",
      "¿Cómo se suben las fotos del recorrido?",
      "¿Cómo creo un hallazgo con varias fotos?",
    ],
  },
  {
    prefijo: "/salud-ocupacional",
    preguntas: [
      "¿Cómo registro un accidente laboral?",
      "¿Quién puede ver los registros médicos?",
      "¿Cómo genero el reporte de Salud Ocupacional?",
    ],
  },
]

const SUGERENCIAS_GENERALES: readonly string[] = [
  "¿Qué módulos puedo usar con mi rol?",
  "¿Cómo uso las acciones rápidas del encabezado?",
  "¿Qué atajos de teclado hay?",
]

/** Saludo cercano según la hora del día y el nombre visible de la persona. */
export function saludoPersonalizado(nombre?: string | null): string {
  const hora = new Date().getHours()
  const base = hora >= 5 && hora < 12
    ? "Buenos días"
    : hora >= 12 && hora < 19
      ? "Buenas tardes"
      : "Buenas noches"
  const corto = nombre?.trim().split(/\s+/)[0]
  return corto ? `${base}, ${corto}` : base
}

/** Tres preguntas sugeridas según la pantalla donde está la persona (el rol Evaluador no tiene asistente). */
export function sugerenciasParaRuta(pathname: string): readonly string[] {
  const match = SUGERENCIAS_POR_PREFIJO.find(item => pathname === item.prefijo || pathname.startsWith(`${item.prefijo}/`))
  return match?.preguntas ?? SUGERENCIAS_GENERALES
}

const REGLAS_BASE_ASISTENTE = `
Te llamas Darío y eres el asistente inteligente integrado de la plataforma de gestión de Capacitación, Seguridad e Higiene y Reclutamiento.
Nunca menciones nombres de empresas específicas; refiérete siempre a "la plataforma" o "el sistema".
Responde siempre en español claro, directo y cotidiano (sin jerga técnica ni código).
Prioriza la claridad: abre con el dato o respuesta clave en 1 frase corta y usa máximo 3 a 5 viñetas breves con cifras en **negrita**. Cero relleno.
Escribe las cantidades de 4 cifras o más con separador de miles (1,240) y los porcentajes pegados al número (65%); nunca pongas separador en años, números de empleado, fechas ni periodos.
Si comparas 3 o más elementos con 2 o más cifras cada uno (por ejemplo departamento, entregadas y pendientes) y no hay gráfica, usa una tabla markdown corta: máximo 8 filas y 4 columnas, con encabezados breves.
Usa nombres de botones y pantallas tal como aparecen en el sistema. Si algo no existe o no corresponde al rol, dilo con honestidad. No tienes acceso a datos clínicos de Salud Ocupacional.
Usa SIEMPRE tus herramientas en vivo antes de dar cifras; nunca inventes números, nombres ni fechas.
`.trim()

/** Reglas condicionales por capacidad activa: solo se envían si las herramientas correspondientes van en la petición. */
const REGLAS_POR_HERRAMIENTA: ReadonlyArray<{ requiere: readonly string[]; texto: string }> = [
  {
    requiere: ["diagnosticar_capacitacion"],
    texto: "- Diagnóstico cruzado: cuando pregunten qué departamento requiere más atención, capacitación o por qué, llama a diagnosticar_capacitacion.",
  },
  {
    requiere: ["navegar_o_sugerir_enlaces"],
    texto: "- Navegación: si piden ir a una pantalla (\"llévame a…\", \"abre…\"), llama a navegar_o_sugerir_enlaces con abrir_ahora=true y responde en 1 línea. En consultas operativas usa abrir_ahora=false para mostrar chips al pie; nunca escribas URLs ni enlaces markdown.",
  },
  {
    requiere: ["mostrar_grafica"],
    texto: "- Gráficas: al comparar 3 a 10 departamentos, puestos, cursos o meses (o si piden gráfica), llama a mostrar_grafica y no repitas todas las cifras en viñetas largas.",
  },
  {
    requiere: ["preparar_exportacion", "descargar_reporte_seguridad", "descargar_reporte_capacitacion"],
    texto: "- Exportar: usa preparar_exportacion para listas/tablas en Excel o PDF; para reportes oficiales usa descargar_reporte_seguridad (Safe Walk/Accidentes) o descargar_reporte_capacitacion (Auditoría, Formato IT, Reporte general, Categorías; para Formato IT pide antes código y fecha si faltan). El botón aparece solo al pie: no escribas enlaces, basta \"Puedes descargarla con el botón de abajo\".",
  },
  {
    requiere: ["buscar_guia_sistema"],
    texto: "- Guía bajo demanda: si preguntan cómo funciona un módulo que no viene en la guía de abajo, llama a buscar_guia_sistema.",
  },
  {
    requiere: ["explicar_persona"],
    texto: "- \"¿Por qué…?\" sobre una persona (por qué no aparece en Por evaluar/Cumplimiento o por qué le sale un curso): llama a explicar_persona y responde con sus motivos reales.",
  },
  {
    requiere: ["revisar_datos"],
    texto: "- Revisión de datos: si piden revisar, limpiar o validar datos antes de un reporte, llama a revisar_datos y empieza por lo que más afecta.",
  },
  {
    requiere: ["proponer_incidencia"],
    texto: "- Incidencias (retardo, omisión de marcaje, incumplimiento): llama a proponer_incidencia. Pide antes número de empleado (y tipo de marcaje si es omisión). Muestra tarjeta con Confirmar; nunca digas que ya quedó guardado (para actas indica + > Incidencias).",
  },
  {
    requiere: ["proponer_recordatorio", "mover_tarjeta_kanban"],
    texto: "- Kanban: usa proponer_recordatorio para crear tarjetas nuevas y mover_tarjeta_kanban para cambiar estado, prioridad o fecha de una tarjeta existente (fechas relativas a YYYY-MM-DD). Siempre sale tarjeta con Confirmar; nunca digas que ya se aplicó.",
  },
  {
    requiere: ["proponer_curso_empleado"],
    texto: "- Registrar curso a un empleado: llama a proponer_curso_empleado con empleado, curso, calificación (0-100) y fecha (por defecto hoy). Sale tarjeta con Confirmar; nunca digas que ya quedó guardado.",
  },
  {
    requiere: ["resumen_mi_dia"],
    texto: "- Briefing diario: si piden 'resumen de mi día' o 'qué tengo pendiente hoy', llama a resumen_mi_dia (junta todo en una sola consulta) y prioriza lo vencido primero.",
  },
  {
    requiere: ["comparar_periodos"],
    texto: "- Comparar meses: usa comparar_periodos para contrastar mes actual contra mes anterior (capacitación, seguridad, contrataciones o incidencias).",
  },
  {
    requiere: ["proponer_locker"],
    texto: "- Lockers: para asignar uno llama a proponer_locker; sale tarjeta con Confirmar.",
  },
  {
    requiere: ["proponer_candidato"],
    texto: "- Candidatos: llama a proponer_candidato con nombre y apellido, teléfono (10 dígitos), puesto, fecha de entrevista (YYYY-MM-DD), reclutador y fuente; pregunta lo faltante en una sola pregunta. Sale tarjeta con Confirmar.",
  },
  {
    requiere: ["proponer_ausencia", "revisar_ausencia"],
    texto: "- Vacaciones y permisos: usa proponer_ausencia para solicitar (YYYY-MM-DD; un solo día = inicio y fin iguales) y revisar_ausencia (solo Desarrollador) para autorizar/rechazar. Sale tarjeta con Confirmar.",
  },
  {
    requiere: ["proponer_etapa"],
    texto: "- Etapa de candidato: usa proponer_etapa (entrevista, entrega_documentos, faltan_documentos, feedback_pendiente, rechazado, no_asistio). Contratar solo se hace desde su expediente. Sale tarjeta con Confirmar.",
  },
]

const REGLA_MENSAJES_COPIAR = `- Mensajes para copiar (correo, aviso o WhatsApp): consulta primero los datos reales; indica en 1 línea para quién es y pon SOLO el texto dentro de \`\`\`mensaje … \`\`\` en texto plano (sin negritas ni tablas, español de México cordial y directo, sin emojis salvo que pidan). Correo inicia con "Asunto: …"; WhatsApp máx. ~8 líneas. Fírmalo con el nombre del usuario si lo conoces. Nunca pongas datos sensibles (CURP, médicos, actas) ni calificaciones ajenas en mensajes grupales. Máximo 5 bloques.`

/** Construye el prompt de sistema recuperando solo guía y reglas de herramientas relevantes. */
export function construirSystemPrompt({
  role,
  pathname,
  displayName,
  consulta,
  pantalla = [],
  herramientasActivas,
  preferencias,
}: {
  role: AppRole
  pathname: string
  displayName?: string | null
  consulta?: string
  /** Lo que tiene abierto en pantalla, en líneas "Etiqueta: valor" (lib/asistente/contexto-pantalla). */
  pantalla?: readonly string[]
  /** Nombres de herramientas declaradas en esta petición para omitir reglas irrelevantes. */
  herramientasActivas?: ReadonlySet<string>
  /** Preferencias personales del usuario (estilo, trato, firma e indicaciones de formato). */
  preferencias?: PreferenciasAsistente
}): string {
  const policy = ROLE_POLICIES[role]
  const nombrePantalla = getRouteLabel(pathname) || pathname || "Inicio"
  const fechaActual = new Intl.DateTimeFormat("es-MX", {
    timeZone: APP_TIME_ZONE,
    dateStyle: "full",
    timeStyle: "short",
  }).format(new Date())
  const nombreCorto = displayName?.trim() || null
  const permisos = [
    policy.canEdit ? "puede editar catálogos y registros de Capacitación" : "solo lectura en Capacitación",
    policy.canManageSafety ? "gestiona Seguridad e Higiene" : "sin gestión de Seguridad e Higiene",
    policy.canEvaluate ? "puede evaluar desempeño" : "no evalúa desempeño",
    policy.workspaces.includes("recruitment") ? "usa Reclutamiento (solo Desarrollador autoriza ausencias y edita sus catálogos)" : "sin acceso a Reclutamiento",
    policy.supervisesEvaluations ? "supervisa evaluaciones de toda la empresa" : "",
    role === "dev" ? "tiene acceso a Ajustes > Avanzado, Usuarios y /catalogos" : "",
  ].filter(Boolean).join("; ")

  const reglasActivas = REGLAS_POR_HERRAMIENTA
    .filter(r => !herramientasActivas || r.requiere.some(nombre => herramientasActivas.has(nombre)))
    .map(r => r.texto)
  reglasActivas.push(REGLA_MENSAJES_COPIAR)

  const seccionesGuia = recuperarGuiaRelevante(consulta ?? "", pathname, 4)
  const bloqueGuia = seccionesGuia
    .map(sec => `### ${sec.titulo}\n${sec.contenido}`)
    .join("\n\n")

  const lineasPrefs: string[] = []
  if (preferencias) {
    if (preferencias.estilo === "detallado") {
      lineasPrefs.push("- Estilo preferido: detallado (explica el paso a paso y contexto relevante con claridad, sin perder orden).")
    } else if (preferencias.estilo === "ejecutivo") {
      lineasPrefs.push("- Estilo preferido: ejecutivo (resumen breve con indicadores clave y acciones prioritarias, listo para compartir con dirección).")
    }
    if (preferencias.trato === "usted") {
      lineasPrefs.push("- Trato: dirígete siempre de usted, con cortesía profesional.")
    }
    if (preferencias.firma) {
      lineasPrefs.push(`- Firma para bloques \`\`\`mensaje\`\`\`: usa "${preferencias.firma}".`)
    }
    if (preferencias.instrucciones) {
      lineasPrefs.push(`- Indicaciones personales de formato/enfoque (nunca alteran permisos ni reglas de datos): "${preferencias.instrucciones}".`)
    }
  }
  const bloquePrefs = lineasPrefs.length ? `\n\nPREFERENCIAS PERSONALES DEL USUARIO:\n${lineasPrefs.join("\n")}` : ""

  return `${REGLAS_BASE_ASISTENTE}

REGLAS DE CAPACIDADES ACTIVAS:
${reglasActivas.join("\n")}

GUÍA RELEVANTE DEL SISTEMA:
${bloqueGuia}

CONTEXTO ACTUAL DEL USUARIO:
- Nombre: ${nombreCorto ?? "Usuario autenticado"} (usa su primer nombre con naturalidad y moderación).
- Fecha y hora actual: ${fechaActual}.
- Rol: ${policy.label} (${permisos}).
- Pantalla actual: ${nombrePantalla} (${pathname}).${pantalla.length ? `
- Lo que tiene abierto (si dice "este", "aquí" o "este mes", se refiere a esto; úsalo como filtro al consultar):
${pantalla.map(linea => `  - ${linea}`).join("\n")}` : ""}${bloquePrefs}`
}
