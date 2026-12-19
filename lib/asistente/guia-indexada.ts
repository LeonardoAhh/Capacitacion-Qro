import { CUMPLIMIENTO_PATH, DNC_PATH, EXAMENES_PATH, FORMATOS_PATH, HR_BIRTHDAYS_PATH, HR_DAILY_REPORT_COMPARISON_PATH, HR_DAILY_REPORT_PATH, HR_DASHBOARD_PATH, HR_DEPARTURE_REASONS_PATH, HR_EMPLOYEES_PATH, HR_HOME_PATH, HR_LEAVE_PATH, HR_LOCKERS_COUNT_PATH, HR_LOCKERS_PATH, HR_PAY_SCALE_PATH, HR_RECRUITMENT_INDICATORS_PATH, PLANTILLA_PATH, PLAN_ANUAL_PATH, PROMOCIONES_PATH } from "@/lib/workspace-paths"
import { DESEMPENO } from "@/lib/desempeno/presentation"
import { ASSIGNMENTS_PATH } from "@/lib/navigation"
export interface SeccionGuia {
  id: string
  titulo: string
  rutas: readonly string[]
  claves: readonly string[]
  contenido: string
}

const STOPWORDS = new Set([
  "como", "cual", "cuales", "cuando", "donde", "para", "por", "que", "quien", "quienes",
  "con", "sin", "del", "las", "los", "una", "uno", "unos", "unas", "este", "esta", "estos",
  "estas", "eso", "esa", "hay", "ver", "veo", "usar", "uso", "hago", "hacer", "puedo", "puede",
  "sistema", "plataforma", "modulo", "pantalla", "pagina",
])

const SINONIMOS: Readonly<Record<string, readonly string[]>> = {
  contrato: ["plantilla", "ingreso", "prueba", "indeterminado", "rg-rec-048", "vencimiento"],
  contratos: ["plantilla", "ingreso", "prueba", "vencimiento"],
  curso: ["cursos", "capacitacion", "cargar", "calificacion", "pendientes", "matriz"],
  cursos: ["curso", "capacitacion", "cargar", "puestos", "dnc", "plan"],
  evaluacion: ["desempeno", "evaluar", "pendientes", "semestral", "cumplimiento", "objetivos"],
  evaluaciones: ["desempeno", "pendientes", "cumplimiento", "fisico", "manual", "regularizacion"],
  evaluador: ["catalogos", "asignaciones", "grupos", "desempeno"],
  objetivo: ["objetivos", "smart", "anio", "hereda", "niveles"],
  objetivos: ["smart", "puesto", "anio", "hereda", "preparar"],
  categoria: ["promociones", "examenes", "ascenso", "elegible"],
  categorias: ["promociones", "reglas", "examenes"],
  examen: ["examenes", "preguntas", "transicion", "banco", "respuestas"],
  hallazgo: ["ehs", "seguridad", "recorrido", "vencidos", "safe"],
  hallazgos: ["ehs", "seguridad", "recorrido", "vencidos"],
  incidencia: ["incidencias", "actas", "retardos", "omisiones", "incumplimientos", "acciones"],
  incidencias: ["actas", "retardos", "omisiones", "incumplimientos", "plantilla"],
  atajo: ["atajos", "teclado", "ctrl", "acciones", "busqueda"],
  atajos: ["teclado", "ctrl", "acciones", "encabezado"],
  tema: ["ajustes", "apariencia", "oscuro", "claro", "contraste", "fuente"],
  exportar: ["excel", "pdf", "descargar", "reporte", "imprimir"],
  faltas: ["ausentismo", "reporte", "incidencias", "asistencia"],
  ausentismo: ["reporte", "diario", "faltas", "area"],
  vacaciones: ["ausencias", "permiso", "solicitud"],
  candidato: ["candidatos", "entrevista", "etapa", "reclutamiento"],
  sueldo: ["tabulador", "salario", "puesto"],
  camion: ["rutas", "transporte", "parada"],
}

export const SECCIONES_GUIA: readonly SeccionGuia[] = [
  {
    id: "espacios",
    titulo: "Espacios de trabajo y barra lateral",
    rutas: [HR_HOME_PATH, "/ehs", "/reclutamiento"],
    claves: ["espacio", "recursos", "humanos", "rh", "capacitacion", "seguridad", "higiene", "reclutamiento", "barra", "lateral", "menu", "seccion"],
    contenido: `- Recursos Humanos, Capacitación, Seguridad e Higiene y Reclutamiento son espacios de trabajo. Al iniciar sesión se entra directo al último que usaste (si tu rol lo tiene); se cambia entre ellos con el selector de espacio.
- Recursos Humanos concentra Dashboard (incluye indicadores de Capacitación y EHS), Empleados, Cumpleaños, Indicadores RYS, Lockers, Motivos de baja, Reporte diario, Tabulador y Vacaciones y permisos.`,
  },
  {
    id: "inicio",
    titulo: `Dashboard (${HR_DASHBOARD_PATH})`,
    rutas: [HR_DASHBOARD_PATH],
    claves: ["dashboard", "inicio", "indicadores", "horas", "cumplimiento", "impartidos", "omision", "marcajes", "retardos", "rg-rec-048", "meta", "grafica"],
    contenido: `- Dashboard (${HR_DASHBOARD_PATH}): tablero con 7 indicadores: Horas de capacitación, Cumplimiento general, Cursos impartidos, Por año de ingreso, Omisión de marcajes, Retardos y RG-REC-048.
- Cada tarjeta tiene filtros a la derecha y botón para ampliar a pantalla completa; al pasar el cursor por la gráfica cambia la cifra mostrada.
- En Omisión y Retardos se filtra por Periodo (Semana o Mes) y Vista (Departamentos o Personal). Cumplimiento general desglosa por puesto al elegir departamento; "Bajo meta" indica que está debajo de la meta de cumplimiento.`,
  },
  {
    id: "kanban",
    titulo: "Tablero Kanban (/kanban)",
    rutas: ["/kanban"],
    claves: ["kanban", "tarjetas", "pendientes", "actividades", "recordatorios", "prioridad", "fecha", "limite", "campana"],
    contenido: `- Kanban (/kanban): tablero colaborativo de actividades y recordatorios por estado (Por hacer, Pendiente, En progreso, Concluido), con prioridad (Alta, Media, Baja), responsable, colaboradores y fecha límite.`,
  },
  {
    id: "desempeno-evaluar",
    titulo: "Evaluar desempeño y captura tardía (/desempeno, /regularizacion)",
    rutas: [DESEMPENO.routes.home, DESEMPENO.routes.late],
    claves: ["desempeno", "evaluar", "calificacion", "operativo", "administrativo", "jefe", "regularizacion", "tardia", "compromisos"],
    contenido: `- Evaluar (/desempeno): se busca al empleado (o se abre con ?q=NUMERO), se revisa el periodo y se captura evaluación operativa, administrativa o de jefe. Los objetivos se cargan solos según puesto y año; actas, retardos e incumplimientos aplican automático.
- Captura tardía (/regularizacion): permite registrar evaluaciones cuyo plazo regular ya cerró.`,
  },
  {
    id: "desempeno-pendientes",
    titulo: "Por evaluar (/pendientes)",
    rutas: [DESEMPENO.routes.pending],
    claves: ["pendientes", "evaluar", "nuevo", "ingreso", "semestrales", "disponible", "vencida", "30", "60", "80"],
    contenido: `- Por evaluar (/pendientes): pestañas Nuevo ingreso (evaluaciones de 30, 60 y 80 días) y Semestrales, con filtros fijos de Periodo y Departamento (/pendientes?vista=semestral&departamento=NOMBRE).
- En Nuevo ingreso se agrupa por área y turno: "Disponible" indica que ya está en ventana para evaluar; en rojo aparece vencida.`,
  },
  {
    id: "objetivos",
    titulo: "Objetivos SMART (/objetivos)",
    rutas: [DESEMPENO.routes.objectives],
    claves: ["objetivos", "smart", "puesto", "anio", "2026", "2027", "hereda", "heredados", "niveles", "preparar"],
    contenido: `- Objetivos (/objetivos): catálogo SMART por puesto y año. Al abrir un puesto se agregan, editan con autoguardado, reordenan o eliminan objetivos, se personaliza un año nuevo o se replica a niveles hermanos (A/B/C/D/E).
- Si un puesto no tiene objetivos propios en un año, hereda los del año previo más reciente. "Preparar año" copia todos los puestos al año siguiente.`,
  },
  {
    id: "cumplimiento-evals",
    titulo: "Cumplimiento de evaluaciones (/cumplimiento)",
    rutas: [CUMPLIMIENTO_PATH],
    claves: ["cumplimiento", "entregas", "fisico", "impreso", "manual", "semestrales", "mensuales", "no aplica"],
    contenido: `- Cumplimiento (/cumplimiento): control de entrega de evaluaciones por departamento, modalidad (Semestrales o Mensuales) y Estado (Entregadas, Pendientes, No aplica).
- El interruptor "Físico" marca recepción del formato firmado; "Manual" registra entregas hechas fuera del sistema previa confirmación.`,
  },
  {
    id: "plantilla",
    titulo: `Empleados y Plantilla (${HR_EMPLOYEES_PATH}, ${PLANTILLA_PATH})`,
    rutas: [HR_EMPLOYEES_PATH, PLANTILLA_PATH],
    claves: ["plantilla", "empleados", "cursos", "departamentos", "puestos", "cargar", "rafaga", "contrato", "prueba", "indeterminado", "ficha", "baja", "eliminar", "incidencias"],
    contenido: `- Empleados (${HR_EMPLOYEES_PATH}, en Recursos Humanos): muestra "Ingreso" ("Nuevo ingreso" o "Atención" si venció una evaluación o el RG-REC-048) y "Fin de contrato" (90 días en contrato a prueba o "Indeterminado"). Al abrir un empleado se edita con autoguardado su ficha, contrato y cursos (las incidencias solo se consultan); "Baja" está al pie.
- Plantilla (${PLANTILLA_PATH}, en Capacitación): apartados Cursos, Departamentos (?seccion=departamentos), Puestos (?seccion=puestos), Cargar cursos (?seccion=cargar-cursos) y Pendientes (?seccion=compartir-pendientes).
- Puestos: autoguarda nombre y cursos requeridos; renombrar actualiza empleados sin perder historial. No se elimina si tiene empleados o está en DNC.
- Cargar cursos: captura en ráfaga fijando curso, fecha y calificación e ingresando números de 4 dígitos.
- Incidencias: se llenan solas al guardar el mes en Reporte diario (${HR_DAILY_REPORT_PATH}). En los Registros de cada empleado solo se consultan; no se editan a mano.`,
  },
  {
    id: "categorias-examenes",
    titulo: "Categorías y Exámenes (/promociones, /examenes)",
    rutas: [PROMOCIONES_PATH, EXAMENES_PATH],
    claves: ["categorias", "promociones", "ascenso", "elegible", "reglas", "examenes", "banco", "preguntas", "generar", "transicion", "historial", "respuestas"],
    contenido: `- Categorías (/promociones): evalúa elegibilidad para cambio de categoría según antigüedad en puesto, porcentaje de cursos, evaluación de desempeño y examen teórico. Reglas editables en /promociones/reglas; reporte descargable en PDF o Excel.
- Exámenes (/examenes): pestañas Banco (?tab=banco; preguntas de opción múltiple o abiertas, generales del departamento o ligadas a puestos; el examen toma primero las del puesto del empleado), Generar (?tab=generar), Historial con hoja de respuestas (?tab=historial) y Reglas por departamento y transición D->C, C->B y B->A (?tab=reglas) con autoguardado.`,
  },
  {
    id: "dnc-plan",
    titulo: "DNC y Plan Anual (/dnc, /plan-anual)",
    rutas: [DNC_PATH, PLAN_ANUAL_PATH],
    claves: ["dnc", "necesidades", "formacion", "plan", "anual", "programacion", "fijos", "importar", "imprimir"],
    contenido: `- DNC (/dnc): detección anual de necesidades por departamento, con "Crear DNC", "Imprimir" y "Agregar necesidad".
- Plan Anual (/plan-anual): calendario anual de cursos por mes, administración de cursos fijos e importación directa desde la DNC.`,
  },
  {
    id: "lockers-uniformes",
    titulo: `Lockers y Uniformes (${HR_LOCKERS_PATH})`,
    rutas: [HR_LOCKERS_PATH],
    claves: ["lockers", "locker", "casillero", "uniformes", "uniforme", "playera", "playeras", "calzado", "tallas", "talla", "stock", "inventario", "entrega", "requisicion", "compra", "renovacion", "aniversario"],
    contenido: `- Lockers y Uniformes (${HR_LOCKERS_PATH}): apartados "Lockers y tallas" y "Stock de uniformes".
- Lockers y tallas: por empleado se captura locker (o "No aplica"), tallas de playera y calzado, género y última entrega. "Lockers disponibles" lista los libres y permite asignar rápido a quien no tiene.
- Uniformes: en cada ciclo (nuevo ingreso a los 30 días, después cada aniversario) tocan 3 playeras y 1 calzado. "Entregar" descuenta del stock y pide firma del empleado; una entrega se puede "Anular" y el stock regresa.
- Stock de uniformes: tres inventarios (Nuevo ingreso, Aniversario, Ventas / Desgaste) con existencia y mínimo; marca "Bajo stock" o "Agotado". "Requisición de compra" (RG-PRO-003) se imprime con las partidas a comprar: una requisición por stock, que se elige arriba, sin mezclar los tres.
- Contar inventario (${HR_LOCKERS_COUNT_PATH}, botón "Contar en bodega" en Stock de uniformes): pensado para el celular. Se elige el stock y el modo (Conteo físico: lo capturado reemplaza la existencia; Entrada de mercancía: se suma), se recorre un artículo a la vez (vacío no cambia; "Hay las mismas" confirma lo del sistema) y al final se revisan las diferencias y se guarda todo. Lo capturado se queda en el celular hasta guardar.`,
  },
  {
    id: "cumpleanos-formatos",
    titulo: `Cumpleaños y Formatos (${HR_BIRTHDAYS_PATH}, /formato-te, /formatos)`,
    rutas: [HR_BIRTHDAYS_PATH, "/formato-te", FORMATOS_PATH],
    claves: ["cumpleanos", "felicitaciones", "correos", "formato", "tiempo", "extra", "te", "imprimir", "blanco"],
    contenido: `- Cumpleaños (${HR_BIRTHDAYS_PATH}): agenda por proximidad, "Enviar correos" de felicitación y "Nuevo cumpleaños".
- Formato TE (/formato-te): captura e impresión de tiempo extra. Formatos (/formatos): plantillas oficiales en blanco (Operativo, Administrativo, Jefe).`,
  },
  {
    id: "seguridad",
    titulo: "Espacio Seguridad e Higiene (/ehs, /recorrido, /salud-ocupacional)",
    rutas: ["/ehs", "/recorrido", "/salud-ocupacional"],
    claves: ["ehs", "seguridad", "safe", "walk", "hallazgos", "recorrido", "celular", "offline", "evidencia", "salud", "ocupacional", "accidentes", "reportes", "indicadores"],
    contenido: `- Safe Walk (/ehs): hallazgos con fotos, responsables, plazo (Corrección Inmediata, 1 semana, 15 días), filtro de semana/vencidos y "Crear".
- Walk Capture (/recorrido): captura móvil sin conexión; en bandeja las fotos se convierten en "Crear hallazgo", "Cerrar hallazgo" o "Descartar".
- Salud Ocupacional (/salud-ocupacional): registro e indicadores de accidentes (datos clínicos confidenciales). Los indicadores EHS (hallazgos, recorridos y accidentes) están al pie de Dashboard (${HR_DASHBOARD_PATH}), y Reportes (/ehs/reportes) genera PDF por semana o por mes.`,
  },
  {
    id: "acciones-atajos",
    titulo: "Acciones rápidas y atajos de teclado",
    rutas: [],
    claves: ["acciones", "rapidas", "boton", "mas", "tecla", "atajos", "ctrl", "buscar", "auditoria", "acta", "retardo", "omision", "incumplimiento", "asistente", "voz", "dictado"],
    contenido: `- Acciones rápidas (botón + del encabezado o tecla N en escritorio): abren modales sin salir de la pantalla.
  - Capturar: Nuevo empleado (E), Incidencias para Actas, Incumplimientos, Retardos y Omisiones (I), Asignar cursos a puesto (C).
  - Reportes: Auditoría (A), Reporte Excel (R), Formato IT (F), Reporte de categorías (G).
- Atajos globales: Ctrl+K (⌘+K) enfoca la búsqueda de la página; Ctrl+B (⌘+B) alterna la barra lateral; Ctrl+J (⌘+J) abre o cierra el asistente (que además soporta dictado por voz en navegadores compatibles); N abre acciones rápidas.`,
  },
  {
    id: "tablas-filtros",
    titulo: "Uso de tablas, filtros y ordenamiento",
    rutas: [],
    claves: ["tabla", "tablas", "filtrar", "filtros", "columnas", "ordenar", "paginacion", "limpiar"],
    contenido: `- Todas las tablas comparten patrón: filtros fijos a la izquierda (Periodo, Mes, Año, Departamento), "+ Filtrar" para condiciones ("es", "no es", "es cualquiera de"), botón "Columnas" para mostrar u ocultar columnas y paginación automática al pie.`,
  },
  {
    id: "catalogos-evaluadores",
    titulo: "Catálogos y asignaciones de evaluadores (/catalogos, /asignaciones)",
    rutas: ["/catalogos", ASSIGNMENTS_PATH, "/guia-evaluador"],
    claves: ["catalogos", "evaluadores", "grupos", "jefes", "areas", "asignaciones", "aparece", "falta", "firma"],
    contenido: `- Catálogos (/catalogos, solo Desarrollador): administra Departamentos (áreas y jefes; el primer jefe es jefe directo) y Grupos de evaluadores (por departamento o globales). La persona evaluada nunca sale como su propia evaluadora.
- Asignaciones (/asignaciones): define qué departamentos completos o personas sueltas ve cada cuenta de evaluador.`,
  },
  {
    id: "reclutamiento-candidatos",
    titulo: "Candidatos y vacantes (/reclutamiento/candidatos, /reclutamiento/vacantes)",
    rutas: ["/reclutamiento/candidatos", "/reclutamiento/vacantes"],
    claves: ["candidatos", "candidato", "entrevista", "etapa", "contratar", "pase", "vacantes", "vacante", "asignar", "reclutador", "fuente"],
    contenido: `- Candidatos: pestañas En proceso, Contratados y Todos, con búsqueda por nombre, puesto o teléfono. "Nuevo candidato" registra nombre, puesto, área, fuente, reclutador y fecha de entrevista (obligatoria).
- Etapas: Entrevista, Entrega de documentos, Faltan documentos, Feedback pendiente (en proceso), Contratado, Rechazado y No asistió. Al abrir un candidato se edita su expediente, se genera el pase de entrevista (imagen para copiar o compartir) y "Contratar" lo liga a su número de empleado (debe existir en Plantilla).
- Vacantes: puestos donde los ocupados no llegan a la plantilla autorizada (autorizados y respaldo), con el resumen arriba. Cada vacante se puede asignar a alguien del equipo con fecha límite; queda como tarjeta en el Kanban de Reclutamiento.`,
  },
  {
    id: "reclutamiento-reporte",
    titulo: `Reporte diario de asistencia (${HR_DAILY_REPORT_PATH})`,
    rutas: [HR_DAILY_REPORT_PATH],
    claves: ["reporte", "diario", "ausentismo", "asistencia", "faltas", "incidencias", "area", "comparativa", "json", "dia", "mes"],
    contenido: `- Dos apartados: Cargar reporte (se pega el JSON del mes) y Reportes guardados. Al abrir un mes se ve el resumen (empleados, incidencias con su % de ausentismo y el cambio contra el mes anterior, día pico y área con más incidencias) y un calendario; un día abre el detalle por área contra la plantilla autorizada y sus incidencias.
- "Guardar" (o "Actualizar") guarda el mes y llena las Incidencias de los empleados del reporte. La Comparativa (${HR_DAILY_REPORT_COMPARISON_PATH}) compara meses guardados y trimestres.
- La meta de ausentismo, los umbrales de alerta y crítico por área y los días festivos se editan en Catálogos › Parámetros.`,
  },
  {
    id: "reclutamiento-rutas",
    titulo: "Rutas de transporte e ingresos (/reclutamiento/rutas)",
    rutas: ["/reclutamiento/rutas"],
    claves: ["rutas", "ruta", "transporte", "camion", "parada", "itinerario", "ocupacion", "turno", "ingresos", "semana", "formatos"],
    contenido: `- Es el inicio de Reclutamiento. A la izquierda, "Ingresos de la semana" y cada ruta con cuántos empleados la usan; la búsqueda encuentra a un empleado y su ruta.
- Cada ruta tiene Ocupación (en dos columnas: por turno contra la capacidad, y por día; al abrir un día: camiones, turnos que viajan y empleados) e Itinerario (paradas y horarios).
- Ingresos de la semana: quién entra, con turno, ruta y parada; imprime la responsiva de credencial y la entrega de contratos (las casillas dejan fuera a quien no se presentó). La ruta de cada empleado se guarda en su ficha de Empleados.`,
  },
  {
    id: "reclutamiento-ausencias",
    titulo: `Vacaciones y permisos (${HR_LEAVE_PATH})`,
    rutas: [HR_LEAVE_PATH],
    claves: ["vacaciones", "permiso", "permisos", "ausencia", "ausencias", "solicitud", "autorizar", "rechazar", "pendiente"],
    contenido: `- Cualquier cuenta con acceso solicita vacaciones o permiso ("Solicitar"); el inicio debe respetar los días de anticipación de Catálogos › Parámetros. Las solicitudes quedan Pendiente, Autorizada o Rechazada.
- Solo Desarrollador autoriza o rechaza (desde el menú de cada fila); quien la pidió puede eliminarla mientras siga pendiente. Los resultados llegan como aviso en la campana.`,
  },
  {
    id: "reclutamiento-indicadores",
    titulo: `Indicadores RYS y motivos de baja (${HR_RECRUITMENT_INDICATORS_PATH}, ${HR_DEPARTURE_REASONS_PATH})`,
    rutas: [HR_RECRUITMENT_INDICATORS_PATH, HR_DEPARTURE_REASONS_PATH],
    claves: ["indicadores", "rys", "contrataciones", "meta", "retencion", "bajas", "eficiencia", "pauta", "reclutador", "motivos", "rotacion", "baja"],
    contenido: `- Indicadores RYS, por mes y con filtro de reclutador: Contrataciones (por semana contra la meta semanal y mensual, y el cambio contra el mes anterior), Retención (bajas de quienes ingresaron en el mes y días promedio de permanencia), Bajas (con su eficiencia contra la meta de permanencia), Candidatos y Pauta.
- Motivos de baja: gráfica de bajas por mes, distribución por tipo y el motivo de cada baja, con filtros de año, mes y tipo. Las bajas se registran al dar de baja a un empleado en Empleados.
- Las metas mensual y semanal de contrataciones vienen de la base (metas por periodo, sin pantalla para editarlas); la retención favorable, la eficiencia y las metas de Pauta se editan en Catálogos › Parámetros.`,
  },
  {
    id: "reclutamiento-tabulador",
    titulo: `Tabulador de sueldos (${HR_PAY_SCALE_PATH})`,
    rutas: [HR_PAY_SCALE_PATH],
    claves: ["tabulador", "sueldo", "sueldos", "salario", "diario", "mensual", "puesto", "anio"],
    contenido: `- Sueldo diario y mensual por puesto y año, con búsqueda. Quien puede editar abre un puesto para cambiarlo, agrega puestos y copia el tabulador de un año al siguiente para actualizarlo.`,
  },
  {
    id: "catalogos-reclutamiento",
    titulo: "Catálogos de Reclutamiento (/catalogos)",
    rutas: ["/catalogos"],
    claves: ["catalogos", "plantilla", "autorizada", "autorizados", "respaldo", "reclutadores", "motivos", "parametros", "meta", "festivos", "umbral"],
    contenido: `- Plantilla autorizada: cuántas personas autorizadas y de respaldo lleva cada puesto base por área, con los ocupados y la diferencia. Es la base de Vacantes y del detalle por área del Reporte diario.
- Reclutadores: nombre, nombre corto, nombre en el pase de entrevista y si cuenta en Indicadores. Motivos de baja: el catálogo que se elige al dar de baja.
- Parámetros: valores del negocio que usa Reclutamiento (meta de ausentismo, alerta y crítico por área, días festivos, retención favorable, eficiencia, metas de Pauta, anticipación y política de vacaciones, fuentes de candidatos). Solo Desarrollador edita estos catálogos.`,
  },
  {
    id: "ajustes",
    titulo: "Ajustes, apariencia y usuarios",
    rutas: [],
    claves: ["ajustes", "configuracion", "apariencia", "tema", "oscuro", "claro", "contraste", "fuente", "perfil", "usuarios", "mantenimiento"],
    contenido: `- Ajustes (botón Ajustes al pie de la barra lateral; abre una ventana con apartados): Apariencia (tema Sistema/Claro/Oscuro, contraste Normal/Alto, tipografía, tamaño del texto, reducir animaciones, paletas y acentos) y Perfil. Desarrollador administra además Usuarios y Avanzado (modo mantenimiento, asignaciones y catálogos).`,
  },
]

const normalizarTexto = (texto: string) =>
  texto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()

export function tokenizar(texto: string): string[] {
  const limpios = normalizarTexto(texto)
    .replace(/[^a-z0-9\s-]/g, " ")
    .split(/\s+/)
    .filter(tok => tok.length >= 2 && !STOPWORDS.has(tok))

  const expandidos = new Set<string>(limpios)
  for (const tok of limpios) {
    const extras = SINONIMOS[tok]
    if (extras) {
      for (const ex of extras) expandidos.add(ex)
    }
  }
  return Array.from(expandidos)
}

/**
 * Recupera solo los fragmentos de la guía relevantes a la conversación y ruta actual
 * usando coincidencia léxica + expansión de sinónimos + impulso por pantalla activa.
 */
export function recuperarGuiaRelevante(
  consulta: string,
  pathname: string,
  topK = 4,
): SeccionGuia[] {
  const tokens = tokenizar(consulta)
  const rutaLimpia = pathname.split("?")[0] || "/"

  const puntuadas = SECCIONES_GUIA.map(seccion => {
    let score = 0
    if (seccion.rutas.some(r => rutaLimpia === r || rutaLimpia.startsWith(`${r}/`))) {
      score += 4.5
    }
    const cuerpoNorm = normalizarTexto(`${seccion.titulo} ${seccion.contenido}`)
    const clavesSet = new Set(seccion.claves.map(normalizarTexto))

    for (const tok of tokens) {
      if (clavesSet.has(tok)) {
        score += 3
      } else if (Array.from(clavesSet).some(c => c.includes(tok) || tok.includes(c))) {
        score += 1.6
      } else if (cuerpoNorm.includes(tok)) {
        score += 1
      }
    }
    return { seccion, score }
  })

  const relevantes = puntuadas
    .filter(item => item.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, topK)
    .map(item => item.seccion)

  if (relevantes.length > 0) return relevantes
  return SECCIONES_GUIA.slice(0, 2)
}
