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
}

export const SECCIONES_GUIA: readonly SeccionGuia[] = [
  {
    id: "espacios",
    titulo: "Espacios de trabajo y barra lateral",
    rutas: ["/inicio", "/ehs", "/reclutamiento"],
    claves: ["espacio", "capacitacion", "seguridad", "higiene", "barra", "lateral", "menu", "seccion"],
    contenido: `- Capacitación, Seguridad e Higiene y Reclutamiento son espacios de trabajo. Al iniciar sesión se entra directo al último que usaste (si tu rol lo tiene); se cambia entre ellos con el selector de espacio de la barra lateral, solo a los que permite tu rol.
- La barra lateral muestra arriba Inicio y Kanban, y debajo secciones colapsables (Desempeño, Capacitación, Motivacional, Herramientas). Ctrl+B oculta o muestra la barra.`,
  },
  {
    id: "inicio",
    titulo: "Tablero de Inicio (/inicio)",
    rutas: ["/inicio"],
    claves: ["inicio", "indicadores", "horas", "cumplimiento", "impartidos", "omision", "marcajes", "retardos", "rg-rec-048", "meta", "grafica"],
    contenido: `- Inicio (/inicio): tablero con 7 indicadores: Horas de capacitación, Cumplimiento general, Cursos impartidos, Por año de ingreso, Omisión de marcajes, Retardos y RG-REC-048.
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
    rutas: ["/desempeno", "/regularizacion"],
    claves: ["desempeno", "evaluar", "calificacion", "operativo", "administrativo", "jefe", "regularizacion", "tardia", "compromisos"],
    contenido: `- Evaluar (/desempeno): se busca al empleado (o se abre con ?q=NUMERO), se revisa el periodo y se captura evaluación operativa, administrativa o de jefe. Los objetivos se cargan solos según puesto y año; actas, retardos e incumplimientos aplican automático.
- Captura tardía (/regularizacion): permite registrar evaluaciones cuyo plazo regular ya cerró.`,
  },
  {
    id: "desempeno-pendientes",
    titulo: "Por evaluar (/pendientes)",
    rutas: ["/pendientes"],
    claves: ["pendientes", "evaluar", "nuevo", "ingreso", "semestrales", "disponible", "vencida", "30", "60", "80"],
    contenido: `- Por evaluar (/pendientes): pestañas Nuevo ingreso (evaluaciones de 30, 60 y 80 días) y Semestrales, con filtros fijos de Periodo y Departamento (/pendientes?vista=semestral&departamento=NOMBRE).
- En Nuevo ingreso se agrupa por área y turno: "Disponible" indica que ya está en ventana para evaluar; en rojo aparece vencida.`,
  },
  {
    id: "objetivos",
    titulo: "Objetivos SMART (/objetivos)",
    rutas: ["/objetivos"],
    claves: ["objetivos", "smart", "puesto", "anio", "2026", "2027", "hereda", "heredados", "niveles", "preparar"],
    contenido: `- Objetivos (/objetivos): catálogo SMART por puesto y año. Al abrir un puesto se agregan, editan con autoguardado, reordenan o eliminan objetivos, se personaliza un año nuevo o se replica a niveles hermanos (A/B/C/D/E).
- Si un puesto no tiene objetivos propios en un año, hereda los del año previo más reciente. "Preparar año" copia todos los puestos al año siguiente.`,
  },
  {
    id: "cumplimiento-evals",
    titulo: "Cumplimiento de evaluaciones (/cumplimiento)",
    rutas: ["/cumplimiento"],
    claves: ["cumplimiento", "entregas", "fisico", "impreso", "manual", "semestrales", "mensuales", "no aplica"],
    contenido: `- Cumplimiento (/cumplimiento): control de entrega de evaluaciones por departamento, modalidad (Semestrales o Mensuales) y Estado (Entregadas, Pendientes, No aplica).
- El interruptor "Físico" marca recepción del formato firmado; "Manual" registra entregas hechas fuera del sistema previa confirmación.`,
  },
  {
    id: "plantilla",
    titulo: "Plantilla, contratos y carga de cursos (/plantilla)",
    rutas: ["/plantilla"],
    claves: ["plantilla", "empleados", "cursos", "departamentos", "puestos", "cargar", "rafaga", "contrato", "prueba", "indeterminado", "ficha", "eliminar", "incidencias"],
    contenido: `- Plantilla (/plantilla): apartados Empleados, Cursos (?seccion=cursos), Departamentos (?seccion=departamentos), Puestos (?seccion=puestos), Cargar cursos (?seccion=cargar-cursos) y Pendientes (?seccion=compartir-pendientes).
- Empleados muestra "Ingreso" ("Nuevo ingreso" o "Atención" si venció una evaluación o el RG-REC-048) y "Fin de contrato" (90 días en contrato a prueba o "Indeterminado").
- Al abrir un empleado se edita con autoguardado su ficha, contrato y cursos (las incidencias solo se consultan); "Eliminar" está al pie.
- Puestos: autoguarda nombre y cursos requeridos; renombrar actualiza empleados sin perder historial. No se elimina si tiene empleados o está en DNC.
- Cargar cursos: captura en ráfaga fijando curso, fecha y calificación e ingresando números de 4 dígitos.
- Incidencias: se llenan solas al guardar el mes en Reclutamiento › Reporte diario (para los empleados del reporte). En los Registros de cada empleado solo se consultan; no se editan a mano.`,
  },
  {
    id: "categorias-examenes",
    titulo: "Categorías y Exámenes (/promociones, /examenes)",
    rutas: ["/promociones", "/examenes"],
    claves: ["categorias", "promociones", "ascenso", "elegible", "reglas", "examenes", "banco", "preguntas", "generar", "transicion", "historial", "respuestas"],
    contenido: `- Categorías (/promociones): evalúa elegibilidad para cambio de categoría según antigüedad en puesto, porcentaje de cursos, evaluación de desempeño y examen teórico. Reglas editables en /promociones/reglas; reporte descargable en PDF o Excel.
- Exámenes (/examenes): pestañas Banco (?tab=banco), Generar (?tab=generar), Historial con hoja de respuestas (?tab=historial) y Reglas por departamento y transición D->C, C->B y B->A (?tab=reglas) con autoguardado.`,
  },
  {
    id: "dnc-plan",
    titulo: "DNC y Plan Anual (/dnc, /plan-anual)",
    rutas: ["/dnc", "/plan-anual"],
    claves: ["dnc", "necesidades", "formacion", "plan", "anual", "programacion", "fijos", "importar", "imprimir"],
    contenido: `- DNC (/dnc): detección anual de necesidades por departamento, con "Crear DNC", "Imprimir" y "Agregar necesidad".
- Plan Anual (/plan-anual): calendario anual de cursos por mes, administración de cursos fijos e importación directa desde la DNC.`,
  },
  {
    id: "lockers-uniformes",
    titulo: "Lockers y Uniformes (/ehs/lockers)",
    rutas: ["/ehs/lockers"],
    claves: ["lockers", "locker", "casillero", "uniformes", "uniforme", "playera", "playeras", "calzado", "tallas", "talla", "stock", "inventario", "entrega", "requisicion", "compra", "renovacion", "aniversario"],
    contenido: `- Lockers y Uniformes (/ehs/lockers): apartados "Lockers y tallas" y "Stock de uniformes".
- Lockers y tallas: por empleado se captura locker (o "No aplica"), tallas de playera y calzado, género y última entrega. "Lockers disponibles" lista los libres y permite asignar rápido a quien no tiene.
- Uniformes: en cada ciclo (nuevo ingreso a los 30 días, después cada aniversario) tocan 3 playeras y 1 calzado. "Entregar" descuenta del stock y pide firma del empleado; una entrega se puede "Anular" y el stock regresa.
- Stock de uniformes: tres inventarios (Nuevo ingreso, Aniversario, Ventas / Desgaste) con existencia y mínimo; marca "Bajo stock" o "Agotado". "Requisición de compra" (RG-PRO-003) se imprime con las partidas a comprar: una requisición por stock, que se elige arriba, sin mezclar los tres.`,
  },
  {
    id: "cumpleanos-formatos",
    titulo: "Cumpleaños y Formatos (/cumpleanos, /formato-te, /formatos)",
    rutas: ["/cumpleanos", "/formato-te", "/formatos"],
    claves: ["cumpleanos", "felicitaciones", "correos", "formato", "tiempo", "extra", "te", "imprimir", "blanco"],
    contenido: `- Cumpleaños (/cumpleanos): agenda por proximidad, "Enviar correos" de felicitación y "Nuevo cumpleaños".
- Formato TE (/formato-te): captura e impresión de tiempo extra. Formatos (/formatos): plantillas oficiales en blanco (Operativo, Administrativo, Jefe).`,
  },
  {
    id: "seguridad",
    titulo: "Espacio Seguridad e Higiene (/ehs, /recorrido, /salud-ocupacional)",
    rutas: ["/ehs", "/recorrido", "/salud-ocupacional"],
    claves: ["ehs", "seguridad", "safe", "walk", "hallazgos", "recorrido", "celular", "offline", "evidencia", "salud", "ocupacional", "accidentes", "reportes"],
    contenido: `- Safe Walk (/ehs): hallazgos con fotos, responsables, plazo (Corrección Inmediata, 1 semana, 15 días), filtro de semana/vencidos y "Crear".
- Walk Capture (/recorrido): captura móvil sin conexión; en bandeja las fotos se convierten en "Crear hallazgo", "Cerrar hallazgo" o "Descartar".
- Occupational Health (/salud-ocupacional): registro e indicadores de accidentes (datos clínicos confidenciales). Indicators (/ehs/indicadores) y Reports (/ehs/reportes) generan gráficas y PDF semanal.`,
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
    rutas: ["/catalogos", "/asignaciones", "/guia-evaluador"],
    claves: ["catalogos", "evaluadores", "grupos", "jefes", "areas", "asignaciones", "aparece", "falta", "firma"],
    contenido: `- Catálogos (/catalogos, solo Desarrollador): administra Departamentos (áreas y jefes; el primer jefe es jefe directo) y Grupos de evaluadores (por departamento o globales). La persona evaluada nunca sale como su propia evaluadora.
- Asignaciones (/asignaciones): define qué departamentos completos o personas sueltas ve cada cuenta de evaluador.`,
  },
  {
    id: "ajustes",
    titulo: "Ajustes, apariencia y usuarios (/ajustes)",
    rutas: ["/ajustes"],
    claves: ["ajustes", "configuracion", "apariencia", "tema", "oscuro", "claro", "contraste", "fuente", "compacto", "perfil", "usuarios", "mantenimiento"],
    contenido: `- Ajustes (/ajustes): Apariencia (tema Sistema/Claro/Oscuro, contraste Normal/Alto, tipografía, densidad compacta, paletas y acentos) y Perfil. Desarrollador administra además Usuarios y Avanzado (modo mantenimiento, asignaciones y catálogos).`,
  },
]

const normalizarTexto = (texto: string) =>
  texto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()

function tokenizar(texto: string): string[] {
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
