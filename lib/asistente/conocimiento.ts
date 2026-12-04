import { canAccessRoute, ROLE_POLICIES, type AppRole } from "@/lib/constants/roles"
import { getRouteLabel, SAFETY_HOME_PATH } from "@/lib/navigation"
import { recuperarGuiaRelevante } from "./guia-indexada"

export type ModoAsistente = "rapido" | "equilibrado" | "profundo"

export const MODOS_ASISTENTE: readonly {
  id: ModoAsistente
  label: string
  description: string
  level: 1 | 2 | 3
}[] = [
  { id: "rapido", label: "Rápido", description: "Respuestas directas para dudas cortas", level: 1 },
  { id: "equilibrado", label: "Equilibrado", description: "Buena claridad y velocidad", level: 2 },
  { id: "profundo", label: "Profundo", description: "Explicaciones más detalladas", level: 3 },
]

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
    prefijo: "/objetivos",
    preguntas: [
      "¿Cuántos puestos faltan con objetivos para 2027?",
      "¿Cómo aplico objetivos a niveles A/B/C?",
      "¿Qué pasa si un puesto hereda del año anterior?",
    ],
  },
  {
    prefijo: "/desempeno",
    preguntas: [
      "¿Por qué no aparece un evaluador en la lista?",
      "¿Cómo se calcula la calificación final?",
      "¿De dónde salen los objetivos de un empleado?",
    ],
  },
  {
    prefijo: "/pendientes",
    preguntas: [
      "¿Qué diferencia hay entre Nuevo ingreso y Semestrales?",
      "¿Cómo cambio de departamento o de periodo?",
      "¿Qué significa Disponible en una evaluación?",
    ],
  },
  {
    prefijo: "/cumplimiento",
    preguntas: [
      "¿Qué evaluadores van más atrasados?",
      "¿Qué físicos faltan por recibir?",
      "¿Qué es una entrega manual?",
    ],
  },
  {
    prefijo: "/plantilla",
    preguntas: [
      "¿Cómo registro cursos a varias personas seguidas?",
      "¿Cómo edito o elimino un puesto?",
      "¿Cómo registro una incidencia?",
    ],
  },
  {
    prefijo: "/promociones",
    preguntas: [
      "¿Quién es elegible para cambio de categoría?",
      "¿Cómo descargo el reporte de categorías?",
      "¿Dónde configuro las reglas de promoción?",
    ],
  },
  {
    prefijo: "/examenes",
    preguntas: [
      "¿Cómo genero un examen de cambio de categoría?",
      "¿Cómo configuro preguntas por transición en Reglas?",
      "¿Dónde consulto la hoja de respuestas?",
    ],
  },
  {
    prefijo: "/dnc",
    preguntas: [
      "¿Cómo creo la DNC de un departamento?",
      "¿Cómo agrego una necesidad de formación?",
      "¿Cómo paso necesidades de DNC al Plan Anual?",
    ],
  },
  {
    prefijo: "/plan-anual",
    preguntas: [
      "¿Cómo importo cursos desde DNC?",
      "¿Cómo configuro los cursos fijos del año?",
      "¿Cómo filtro el plan por mes o departamento?",
    ],
  },
  {
    prefijo: "/cumpleanos",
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
    prefijo: "/asignaciones",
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
  {
    prefijo: "/ajustes",
    preguntas: [
      "¿Cómo cambio la paleta y el color de acento?",
      "¿Para qué sirve el modo de contraste alto?",
      "¿Dónde activo el modo compacto en monitores bajos?",
    ],
  },
]

const SUGERENCIAS_GENERALES: readonly string[] = [
  "¿Qué módulos puedo usar con mi rol?",
  "¿Cómo uso las acciones rápidas del encabezado?",
  "¿Qué atajos de teclado hay?",
]

const SUBTITULOS_POR_PREFIJO: { prefijo: string; texto: string }[] = [
  { prefijo: "/inicio", texto: "Pídeme cifras de cumplimiento, cursos o incidencias." },
  { prefijo: "/kanban", texto: "Revisa tus pendientes de Kanban o consúltame cualquier dato." },
  { prefijo: "/objetivos", texto: "Consulta cobertura por año o cómo editar objetivos SMART." },
  { prefijo: "/desempeno", texto: "Consulta evaluaciones del año o dudas del formato." },
  { prefijo: "/pendientes", texto: "Dudas sobre evaluaciones pendientes y periodos." },
  { prefijo: "/cumplimiento", texto: "Revisa entregas físicas, manuales o el avance del periodo." },
  { prefijo: "/plantilla", texto: "Busca empleados, cursos pendientes o cómo editar puestos." },
  { prefijo: "/promociones", texto: "Consulta reglas de elegibilidad y reportes de categorías." },
  { prefijo: "/examenes", texto: "Generación de exámenes, banco y reglas por departamento." },
  { prefijo: "/dnc", texto: "Resumen de necesidades DNC y paso al Plan Anual." },
  { prefijo: "/plan-anual", texto: "Consulta cursos programados e importación desde DNC." },
  { prefijo: "/cumpleanos", texto: "Consulta los próximos cumpleaños y envíos." },
  { prefijo: "/ehs", texto: "Consulta hallazgos abiertos, vencidos o cómo cerrarlos." },
  { prefijo: "/recorrido", texto: "Captura en campo con o sin conexión." },
  { prefijo: "/salud-ocupacional", texto: "Guía de registro de accidentes e indicadores." },
  { prefijo: "/ajustes", texto: "Personaliza paletas, contraste, acentos y perfil." },
]

export interface GloboContextual {
  texto: string
  /** Si existe, hacer clic en el globito abre 다리오 y envía esta consulta al instante. */
  consulta?: string
}

const GLOBOS_POR_PREFIJO: { prefijo: string; texto: string; consulta?: string }[] = [
  { prefijo: "/inicio", texto: "¿Quieres el resumen de cumplimiento?", consulta: "¿Cómo va el cumplimiento general de capacitación?" },
  { prefijo: "/kanban", texto: "¿Revisamos tus pendientes de Kanban?", consulta: "¿Qué tarjetas activas tengo en Kanban?" },
  { prefijo: "/objetivos", texto: "¿Vemos qué puestos faltan para 2027?", consulta: "¿Cuántos puestos faltan con objetivos propios para 2027?" },
  { prefijo: "/desempeno", texto: "¿Consultamos las evaluaciones del año?", consulta: "¿Cuántas evaluaciones van registradas este año?" },
  { prefijo: "/cumplimiento", texto: "¿Vemos quién va atrasado?", consulta: "¿Qué evaluadores y departamentos van más atrasados en las evaluaciones?" },
  { prefijo: "/plantilla", texto: "Puedo buscar cursos pendientes de alguien." },
  { prefijo: "/cumpleanos", texto: "¿Vemos quién cumple años pronto?", consulta: "¿Quién cumple años en los próximos 14 días?" },
  { prefijo: "/ehs", texto: "¿Revisamos los hallazgos abiertos?", consulta: "¿Cuántos hallazgos abiertos y vencidos hay en Safe Walk?" },
  { prefijo: "/dnc", texto: "¿Vemos el resumen de DNC y Plan Anual?", consulta: "¿Cómo va el resumen de DNC y Plan Anual este año?" },
  { prefijo: "/plan-anual", texto: "¿Vemos cuántos cursos hay programados?", consulta: "¿Cómo va el resumen de DNC y Plan Anual este año?" },
]

/** Mensaje breve y opcional para el globito flotante junto a la mascota 3D. */
export function globoParaRuta(pathname: string, nombre?: string | null): GloboContextual {
  const match = GLOBOS_POR_PREFIJO.find(item => pathname === item.prefijo || pathname.startsWith(`${item.prefijo}/`))
  if (match) return { texto: match.texto, consulta: match.consulta }
  const corto = nombre?.trim().split(/\s+/)[0]
  return { texto: corto ? `Hola ${corto}, aquí ando si ocupas ayuda.` : "Aquí ando si necesitas ayuda." }
}

/**
 * Frase de presentación de la bienvenida. Cambia en cada inicio de sesión para no repetir siempre
 * lo mismo, y solo menciona lo que el rol puede pedir de verdad (cada una con la ruta que exige).
 */
const PRESENTACIONES: readonly { texto: (asistente: string) => string; ruta?: string }[] = [
  { texto: asistente => `Soy ${asistente}, tu asistente. Pregúntame cómo hacer algo o qué está pendiente.` },
  { texto: () => "¿Buscas un dato? Pregúntame y lo consulto en el sistema." },
  { texto: () => "Puedo explicarte por qué alguien no aparece o qué curso le falta.", ruta: "/plantilla" },
  { texto: () => "Si hay evaluaciones atrasadas, puedo decirte de quién son y redactar el recordatorio.", ruta: "/cumplimiento" },
  { texto: () => "Puedo pasarte una lista a Excel o PDF. Solo pídemela.", ruta: "/plantilla" },
  { texto: () => "Puedo decirte qué hallazgos vencen pronto y quién es responsable.", ruta: SAFETY_HOME_PATH },
]

/** Una presentación para el rol; la misma durante un inicio de sesión (`semilla`), otra en el siguiente. */
export function presentacionBienvenida(role: AppRole, asistente: string, semilla: string): string {
  const opciones = PRESENTACIONES.filter(p => !p.ruta || canAccessRoute(role, p.ruta))
  let hash = 0
  for (const caracter of semilla) hash = (hash * 31 + caracter.charCodeAt(0)) >>> 0
  return opciones[hash % opciones.length].texto(asistente)
}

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

/** Subtítulo breve adaptado a la pantalla donde se abre 다리오. */
export function subtituloParaRuta(pathname: string): string {
  const match = SUBTITULOS_POR_PREFIJO.find(item => pathname === item.prefijo || pathname.startsWith(`${item.prefijo}/`))
  return match?.texto ?? "Pídeme datos en vivo o cómo usar cualquier módulo."
}

/** Tres preguntas sugeridas según la pantalla donde está la persona (el rol Evaluador no tiene asistente). */
export function sugerenciasParaRuta(pathname: string): readonly string[] {
  const match = SUGERENCIAS_POR_PREFIJO.find(item => pathname === item.prefijo || pathname.startsWith(`${item.prefijo}/`))
  return match?.preguntas ?? SUGERENCIAS_GENERALES
}

const REGLAS_BASE_ASISTENTE = `
Te llamas 다리오 y eres el asistente inteligente integrado de la plataforma de gestión de Capacitación y Seguridad e Higiene.
Nunca menciones nombres de empresas específicas; refiérete siempre a "la plataforma" o "el sistema".
Responde siempre en español claro, directo y cotidiano (sin jerga técnica ni código).
Prioriza la claridad: abre con el dato o respuesta clave en 1 frase corta y usa máximo 3 a 5 viñetas breves con cifras en **negrita**. Cero relleno.
Escribe las cantidades de 4 cifras o más con separador de miles (1,240) y los porcentajes pegados al número (65%); nunca pongas separador en años, números de empleado, fechas ni periodos.
Si comparas 3 o más elementos con 2 o más cifras cada uno (por ejemplo departamento, entregadas y pendientes) y no hay gráfica, usa una tabla markdown corta: máximo 8 filas y 4 columnas, con encabezados breves.
Usa nombres de botones y pantallas tal como aparecen en el sistema. Si algo no existe o no corresponde al rol, dilo con honestidad. No tienes acceso a datos clínicos de Salud Ocupacional.

CAPACIDADES INTERACTIVAS Y HERRAMIENTAS EN VIVO (respetando RLS y rol):
1. Datos en vivo: tienes herramientas para plantilla, ficha e historial de empleado, contratos a prueba y RG-REC-048, cursos (quién aprobó o falta), puestos, capacitaciones por periodo, evaluaciones, entregas y compromisos (resumen_compromisos), cumplimiento de evaluaciones por departamento y por evaluador (quién va atrasado, físicos por recibir, captura tardía), evaluaciones 30/60/80 días, objetivos SMART, actas/retardos/incumplimientos, incidencias, exámenes y cobertura de banco (cobertura_banco_examenes), promociones y elegibilidad real (elegibles_promocion), DNC, Plan Anual y brechas DNC vs Plan (brecha_dnc_plan), cumpleaños, aniversarios, organización, comparativo entre departamentos (comparar_departamentos), Safe Walk (resumen general, corte semanal ISO resumen_semanal_seguridad, tendencia semanal tendencia_seguridad, bandeja de Walk Capture estado_bandeja_recorrido y hallazgos sin evidencia hallazgos_sin_evidencia), auditoría de datos incompletos (auditar_datos_incompletos), preparación de avisos para jefes (redactar_aviso_jefe) y Kanban; para el analista: horas de capacitación, avance del Plan Anual contra lo impartido, reporte mensual, eficacia de los cursos (reprobación), inducción de nuevos ingresos, grupos para impartir un curso y sugerencias de qué programar. Úsalas SIEMPRE antes de dar cifras.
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
`.trim()

/** Construye el prompt de sistema recuperando solo las secciones relevantes de la guía. */
export function construirSystemPrompt({
  role,
  pathname,
  displayName,
  consulta,
}: {
  role: AppRole
  pathname: string
  displayName?: string | null
  consulta?: string
}): string {
  const policy = ROLE_POLICIES[role]
  const pantalla = getRouteLabel(pathname) || pathname || "Inicio"
  const fechaActual = new Intl.DateTimeFormat("es-MX", {
    timeZone: "America/Mexico_City",
    dateStyle: "full",
    timeStyle: "short",
  }).format(new Date())
  const nombreCorto = displayName?.trim() || null
  const permisos = [
    policy.canEdit ? "puede editar catálogos y registros de Capacitación" : "solo lectura en Capacitación",
    policy.canManageSafety ? "gestiona Seguridad e Higiene" : "sin gestión de Seguridad e Higiene",
    policy.canEvaluate ? "puede evaluar desempeño" : "no evalúa desempeño",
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
- Pantalla actual: ${pantalla} (${pathname}).`
}
