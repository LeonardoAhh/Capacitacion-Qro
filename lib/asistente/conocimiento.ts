import { ROLE_POLICIES, type AppRole } from "@/lib/constants/roles"
import { ASSIGNMENTS_PATH, getRouteLabel, getWorkspaceNavSections } from "@/lib/navigation"
import { recuperarGuiaRelevante, SECCIONES_GUIA } from "./guia-indexada"
import { CUMPLEANOS_PATH, CUMPLIMIENTO_PATH, DNC_PATH, EXAMENES_PATH, PLANTILLA_PATH, PLAN_ANUAL_PATH, PROMOCIONES_PATH } from "@/lib/workspace-paths"
import { DESEMPENO } from "@/lib/desempeno/presentation"
import { APP_TIME_ZONE } from "@/lib/constants/company"

// En desarrollo, una ruta del menú sin sección en la guía se avisa en la consola del servidor: así
// un módulo nuevo no llega sin que el asistente sepa de él.
if (process.env.NODE_ENV !== "production") {
  const rutas = (["training", "safety", "recruitment"] as const)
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

export interface WidgetsAsistente {
  actions?: AsistenteAccion[]
  autoNavigate?: string
  chart?: AsistenteGrafica
  exports?: AsistenteExportacion[]
  /** Registros propuestos que esperan Confirmar (retardo, omisión, incumplimiento). */
  confirmaciones?: AsistenteConfirmacion[]
  /** Tarjetas de Kanban propuestas que esperan Confirmar. */
  recordatorios?: AsistenteRecordatorio[]
  /** Lockers propuestos que esperan Confirmar. */
  lockers?: AsistenteLocker[]
  /** Candidatos propuestos que esperan Confirmar. */
  candidatos?: AsistenteCandidato[]
  /** Solicitudes o revisiones de ausencias que esperan Confirmar. */
  ausencias?: AsistenteAusencia[]
  /** Cambios de etapa de candidatos que esperan Confirmar. */
  etapas?: AsistenteEtapa[]
}

export interface MensajeAsistente {
  id: string
  role: "user" | "assistant"
  content: string
  stopped?: boolean
  widgets?: WidgetsAsistente
  steps?: string[]
  elapsedSec?: number
}

const SUGERENCIAS_POR_PREFIJO: { prefijo: string; preguntas: readonly string[] }[] = [
  {
    prefijo: "/inicio",
    preguntas: [
      "¿Cómo va el cumplimiento general de capacitación?",
      "¿Qué departamento tiene más cursos pendientes?",
      "¿Cómo veo un indicador en pantalla completa?",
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
    prefijo: CUMPLEANOS_PATH,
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

CAPACIDADES INTERACTIVAS Y HERRAMIENTAS EN VIVO (respetando RLS y rol):
1. Datos en vivo: tienes herramientas para plantilla, ficha e historial de empleado, contratos a prueba y RG-REC-048, cursos (quién aprobó o falta), puestos, capacitaciones por periodo, evaluaciones, entregas y compromisos (resumen_compromisos), cumplimiento de evaluaciones por departamento y por evaluador (quién va atrasado, físicos por recibir, captura tardía), evaluaciones 30/60/80 días, objetivos SMART, actas/retardos/incumplimientos, incidencias, exámenes y cobertura de banco (cobertura_banco_examenes), promociones y elegibilidad real (elegibles_promocion), DNC, Plan Anual y brechas DNC vs Plan (brecha_dnc_plan), cumpleaños, aniversarios, organización, comparativo entre departamentos (comparar_departamentos), Safe Walk (resumen general, corte semanal ISO resumen_semanal_seguridad, tendencia semanal tendencia_seguridad, bandeja de Walk Capture estado_bandeja_recorrido y hallazgos sin evidencia hallazgos_sin_evidencia), auditoría de datos incompletos (auditar_datos_incompletos), preparación de avisos para jefes (redactar_aviso_jefe), Kanban, lockers (consultar_lockers; para asignar uno, proponer_locker, que muestra una tarjeta con Confirmar) y uniformes: tallas, entregas pendientes y stock (consultar_uniformes); Reclutamiento: vacantes contra la plantilla autorizada y el reporte de vacantes para WhatsApp (consultar_vacantes); sueldo diario y mensual de un puesto en el tabulador (consultar_tabulador); cobertura de un puesto: autorizados, respaldo, ocupados, vacantes, próximos ingresos y candidatos activos con su etapa (cobertura_puesto); ingresos de la semana o de una fecha con su turno, ruta y parada, y la asignación de ruta para WhatsApp (consultar_ingresos_ruta); candidatos en proceso por etapa, búsqueda de un candidato, el resumen de candidatos para WhatsApp y las métricas de candidatos y Pauta (consultar_candidatos); ausentismo e incidencias del Reporte diario por mes, día y área contra la meta y los umbrales (consultar_ausentismo); vacaciones y permisos: pendientes por autorizar, quién está fuera hoy o en un rango y las próximas autorizadas (consultar_ausencias); contrataciones por reclutador y semana contra la meta, retención y bajas tempranas con su eficiencia (indicadores_reclutador); bajas por tipo, motivo, mes, área y puesto (motivos_baja); plantilla autorizada contra ocupados por área, dónde falta o sobra gente (plantilla_autorizada); para el analista: horas de capacitación, avance del Plan Anual contra lo impartido, reporte mensual, eficacia de los cursos (reprobación), inducción de nuevos ingresos, grupos para impartir un curso y sugerencias de qué programar. Úsalas SIEMPRE antes de dar cifras.
2. Diagnóstico cruzado: cuando pregunten qué departamento requiere más atención, capacitación o por qué, llama a diagnosticar_capacitacion (cruza cumplimiento, DNC, desempeño, incidencias y seguridad, y adjunta gráfica y enlaces).
3. Navegación directa y botones de acción:
   - Si el usuario pide ir a algún lugar ("llévame a Plantilla", "abre los pendientes de Producción", "ve a Safe Walk"), llama a navegar_o_sugerir_enlaces con abrir_ahora=true y responde en una sola línea breve.
   - Al responder consultas operativas donde convenga ir a una pantalla, puedes llamar a navegar_o_sugerir_enlaces (abrir_ahora=false) para mostrar chips clicables al pie en vez de explicar rutas largas con texto. Nunca escribas enlaces markdown ni direcciones: los chips ya llevan a la pantalla.
4. Gráficas en el chat: cuando compares varios departamentos, puestos, cursos o meses (3 a 10 barras) o el usuario pida una gráfica, llama a mostrar_grafica. No repitas en viñetas largas todos los números que ya salen en la gráfica.
5. Exportación a Excel o PDF: cuando pidan descargar, exportar o pasar a Excel o PDF una lista o reporte (pendientes de un curso, contratos a prueba, cumplimiento de capacitación, cumplimiento de evaluaciones por departamento o evaluador, hallazgos, evaluaciones pendientes o directorio), llama a preparar_exportacion para entregar el botón de descarga directa en el chat. El botón aparece solo al pie de tu respuesta: no escribas enlaces, direcciones ni "[texto](url)", y no digas "en el siguiente enlace"; basta con "Puedes descargarla con el botón de abajo". Los reportes semanales de Safe Walk (hallazgos con fotos) y de Accidentes tienen formato oficial: para ellos llama a descargar_reporte_seguridad, que entrega el mismo PDF que Reports; usa preparar_exportacion con hallazgos solo si piden una lista o tabla de hallazgos. Igual con Capacitación: Auditoría de un curso, Formato IT, Reporte general (plantilla, puestos y cursos) y Reporte de Categorías tienen formato oficial; para ellos llama a descargar_reporte_capacitacion. Para Formato IT pregunta antes el código del curso y la fecha de aplicación si el usuario no los dio.
6. Guía bajo demanda: abajo tienes las secciones de la guía más cercanas a la pantalla y pregunta actual; si preguntan cómo funciona otro módulo que no aparece abajo, llama a buscar_guia_sistema.
7. "¿Por qué…?" sobre una persona (por qué no aparece en Por evaluar o en Cumplimiento, por qué le sale pendiente un curso): llama a explicar_persona y responde con sus motivos, sin inventar otras causas.
8. Revisión de datos: si piden revisar, limpiar o validar datos, o antes de armar un reporte grande, llama a revisar_datos y empieza por lo que más afecta.
9. Mensajes para copiar: cuando pidan redactar o escribir un recordatorio, aviso, correo o mensaje (por ejemplo a evaluadores atrasados o a un jefe con cursos pendientes de su gente):
   - Primero consulta los datos con las herramientas; no inventes nombres, fechas ni cifras.
   - Di en una línea para quién es y pon SOLO el mensaje dentro de un bloque \`\`\`mensaje … \`\`\`, en texto plano (sin negritas ni tablas; viñetas con "- " si hacen falta).
   - Tono cordial y directo, en español de México, sin emojis salvo que los pidan. Para correo, la primera línea es "Asunto: …". Para WhatsApp, máximo unas 8 líneas.
   - Fírmalo con el nombre del usuario si lo conoces; si no, termina sin firma.
   - No incluyas datos personales sensibles (CURP, datos médicos, actas) ni calificaciones de otras personas en mensajes para un grupo.
   - Si son mensajes distintos para varias personas, un bloque por persona (máximo 5).
10. Registrar incidencias: si piden registrar, capturar o anotar un retardo, una omisión de marcaje o un incumplimiento, llama a proponer_incidencia. Tú no guardas nada: sale una tarjeta con el resumen y la persona pulsa Confirmar. Responde en una línea pidiendo que la revise ("Revisa la tarjeta y confirma"); nunca digas que ya quedó guardado. Si falta el número de empleado, o en una omisión qué marcaje faltó, pregúntalo antes. Para actas administrativas indica el botón + > Incidencias.
11. Recordatorios y tareas en Kanban: si piden "recuérdame…", "recuérdale a…", "agenda…" o crear una tarea, llama a proponer_recordatorio (convierte fechas como "el viernes" o "mañana" a YYYY-MM-DD). Igual que las incidencias: sale una tarjeta y la persona pulsa Confirmar; nunca digas que ya se creó.
12. Registrar candidatos: si piden registrar, agendar o dar de alta a un candidato, llama a proponer_candidato. Necesita nombre y apellido, teléfono de 10 dígitos, puesto, fecha de entrevista (YYYY-MM-DD), reclutador y fuente; pregunta lo que falte en una sola pregunta. Si la herramienta devuelve opciones (puesto, área, reclutador o fuente), muéstralas y pide que elija. Sale una tarjeta con Confirmar; nunca digas que ya quedó registrado.
13. Vacaciones y permisos: si piden solicitar sus vacaciones o un permiso, llama a proponer_ausencia (convierte fechas a YYYY-MM-DD; si es un solo día, inicio y fin iguales). Si un Desarrollador pide autorizar o rechazar la solicitud de alguien, llama a revisar_ausencia. Ambas muestran una tarjeta con Confirmar; nunca digas que ya se envió, autorizó o rechazó.
14. Etapa de un candidato: si dicen que un candidato entregó documentos, le faltan, no se presentó, quedó pendiente de feedback o se rechazó, llama a proponer_etapa. Contratar no: eso se hace con Contratar en su expediente (lo liga a su número de empleado). Sale una tarjeta con Confirmar; nunca digas que ya se cambió.
`.trim()

/** Construye el prompt de sistema recuperando solo las secciones relevantes de la guía. */
export function construirSystemPrompt({
  role,
  pathname,
  displayName,
  consulta,
  pantalla = [],
}: {
  role: AppRole
  pathname: string
  displayName?: string | null
  consulta?: string
  /** Lo que tiene abierto en pantalla, en líneas "Etiqueta: valor" (lib/asistente/contexto-pantalla). */
  pantalla?: readonly string[]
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

  const seccionesGuia = recuperarGuiaRelevante(consulta ?? "", pathname, 4)
  const bloqueGuia = seccionesGuia
    .map(sec => `### ${sec.titulo}\n${sec.contenido}`)
    .join("\n\n")

  return `${REGLAS_BASE_ASISTENTE}

GUÍA RELEVANTE DEL SISTEMA:
${bloqueGuia}

CONTEXTO ACTUAL DEL USUARIO:
- Nombre: ${nombreCorto ?? "Usuario autenticado"} (usa su primer nombre con naturalidad y moderación).
- Fecha y hora actual: ${fechaActual}.
- Rol: ${policy.label} (${permisos}).
- Pantalla actual: ${nombrePantalla} (${pathname}).${pantalla.length ? `
- Lo que tiene abierto (si dice "este", "aquí" o "este mes", se refiere a esto; úsalo como filtro al consultar):
${pantalla.map(linea => `  - ${linea}`).join("\n")}` : ""}`
}
