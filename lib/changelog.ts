/**
 * Novedades del sistema que ven los usuarios ("changelog").
 * Agrega la entrada nueva AL INICIO de la lista con cada cambio que se suba;
 * el `id` nuevo es lo que enciende el aviso para quien aún no la ha visto.
 * Redacta para quien usa el sistema: qué puede hacer ahora y dónde, sin términos técnicos.
 */

/** Pide abrir el asistente (con una pregunta opcional) desde fuera de él, p. ej. desde Novedades. */
export const ABRIR_ASISTENTE_EVENT = "asistente:abrir"
export function abrirAsistente(consulta?: string) {
  window.dispatchEvent(new CustomEvent<{ consulta?: string }>(ABRIR_ASISTENTE_EVENT, { detail: { consulta } }))
}

/** Sección del sistema donde ocurre el cambio; la lista agrupa por sección con su ícono del menú. */
export type SeccionNovedad =
  | "Inicio"
  | "Categorías"
  | "Exámenes"
  | "Nuevos Empleados"
  | "Plantilla"
  | "Búsqueda"
  | "Safe Walk"
  | "Occupational Health"
  | "Indicators"
  | "Reports"
  | "Formato TE"
  | "Reclutamiento"
  | "Menú"
  | "Diseño"
  | "General"

export interface Novedad {
  /** Único y estable; por convención la fecha más un sufijo si hay varias el mismo día. */
  id: string
  /** "AAAA-MM-DD" */
  fecha: string
  /** Título corto (máx. ~35 caracteres) para mantenerse en una línea en el modal. */
  titulo: string
  cambios: { seccion: SeccionNovedad; texto: string }[]
  /** Presentación interactiva en lugar de la lista (los `cambios` quedan como texto de respaldo). */
  interactiva?: "asistente" | "asistente-funciones" | "mejoras" | "firma" | "cierre" | "reclutamiento" | "diseno"
}

export const CHANGELOG: readonly Novedad[] = [
  {
    id: "2026-12-17",
    fecha: "2026-12-17",
    titulo: "Un diseño para concentrarte",
    interactiva: "diseno",
    cambios: [
      { seccion: "Diseño", texto: "El menú ahora está arriba, en una sola línea: ves el ícono de cada página y el nombre solo de donde estás." },
      { seccion: "Diseño", texto: "Tu página usa todo el ancho de la pantalla; en monitores pequeños caben más columnas y renglones." },
      { seccion: "Diseño", texto: "Perfil, Ajustes, Novedades y Cerrar sesión están en tu foto, arriba a la derecha." },
      { seccion: "Búsqueda", texto: "La búsqueda es la lupa de arriba: tócala o presiona Ctrl K." },
      { seccion: "Diseño", texto: "En el celular, los apartados de cada página son botones que deslizas de lado." },
      { seccion: "General", texto: "Quitamos lo que no hacía falta, como la campana de avisos, para que te concentres en tu trabajo." },
    ],
  },
  {
    id: "2026-12-09",
    fecha: "2026-12-09",
    titulo: "Nuestro sistema está completo",
    interactiva: "cierre",
    cambios: [
  {
    seccion: "General",
    texto: "Hoy concluyo el desarrollo y la implementación del sistema para ViñoPlastic Inyección, S.A. de C.V. Después de 548 días de trabajo, ajustes y mejoras, el proyecto está listo: funciona en celular, tablet y computadora, ofrece una navegación ágil y cuenta con el diseño que buscamos desde el inicio."
  },
  {
    seccion: "General",
    texto: "Ha sido un camino de retos, aprendizajes y cambios que hicieron posible llegar a este resultado."
  },
  {
    seccion: "General",
    texto: "Espero que disfruten este proyecto tanto como disfruté construirlo. Está hecho con dedicación, compromiso y mucho cariño. Diseñado por LAHH."
  },
],
  },
  {
    id: "2026-12-09-2",
    fecha: "2026-12-09",
    titulo: "Reclutamiento, ahora aquí",
    interactiva: "reclutamiento",
    cambios: [
      { seccion: "Reclutamiento", texto: "Nuevo espacio de Reclutamiento: candidatos, vacantes, rutas, ausencias, indicadores y reporte diario en un solo lugar." },
      { seccion: "Reclutamiento", texto: "Candidatos: registra a cada persona, sigue en qué etapa va y comparte su pase de entrevista como imagen." },
      { seccion: "Reclutamiento", texto: "Vacantes: ve qué puestos necesitan gente y cuántos faltan." },
      { seccion: "Reclutamiento", texto: "Rutas: los ingresos de cada semana con su ruta y parada, y las hojas de credencial y entrega de contratos listas para imprimir." },
      { seccion: "Plantilla", texto: "El alta y la ficha del empleado van por pasos e incluyen su ruta, parada y horario. Ahora también puedes filtrar por área y puesto." },
      { seccion: "General", texto: "Pregúntale al asistente cómo va un puesto: autorizados, vacantes, quién está por ingresar y qué candidatos hay. También te prepara los mensajes para WhatsApp." },
    ],
  },
  {
    id: "2026-12-08",
    fecha: "2026-12-08",
    titulo: "Menos papel",
    interactiva: "firma",
    cambios: [
      { seccion: "General", texto: "Campaña Menos papel por el medio ambiente: ¿qué te quita más tiempo, dónde capturas más, qué tardas en buscar o qué sigue en papel o Excel? Cuentanos tu idea y la volvemos real." },
      { seccion: "General", texto: "Al guardar una evaluación de desempeño toca Firmar: firmas tú y luego el colaborador en la misma pantalla, sin imprimir." },
      { seccion: "General", texto: "Recursos Humanos firma después en Cumplimiento y la evaluación cuenta como recibida." },
      { seccion: "General", texto: "Imprimir sigue igual. Si la evaluación se firmó en pantalla, el formato impreso sale con las firmas." },
      { seccion: "General", texto: "Nuevo módulo Lockers y Uniformes en Seguridad e Higiene: asigna lockers, tallas y marca No aplica directo en la tabla; al dar de baja a alguien, su locker queda disponible solo." },
      { seccion: "General", texto: "Stock de uniformes en 3 inventarios (nuevo ingreso, aniversario y ventas/desgaste), entregas pendientes con firma en pantalla y requisición RG-PRO-003 en carta con anexo de tallas." },
    ],
  },
  {
    id: "2026-12-07",
    fecha: "2026-12-07",
    titulo: "Mejoras en todo el sistema",
    interactiva: "mejoras",
    cambios: [
      { seccion: "General", texto: "Darío ahora está arriba, junto a la campana: tócalo y se abre a un lado sin tapar tu página." },
      { seccion: "General", texto: "La campana abre tus avisos en el mismo lugar, a la derecha. Si abres uno, el otro se cierra." },
      { seccion: "General", texto: "Las fichas de Kanban, Plantilla, Plan Anual, DNC y accidentes primero se ven completas; toca Editar para cambiar algo y Listo al terminar." },
      { seccion: "General", texto: "Las tarjetas de Kanban se leen más fácil y para cambiarlas de columna se arrastran. Ya no están checklist, comentarios, plantillas, Mi día ni pedir apoyo." },
      { seccion: "Diseño", texto: "Al abrir el sistema te recibe el logo de ViñoPlastic, que se arma antes de entrar. Sale una vez y lo saltas tocando la pantalla." },
      { seccion: "Diseño", texto: "Se ve bien en celular, tablet y computadora. Cargar cursos ya no se queda cargando, Kanban acomoda sus columnas al espacio que tienes y hay una nueva barra para desplazarte." },
    ],
  },
  {
    id: "2026-12-04-3",
    fecha: "2026-12-04",
    titulo: "Darío ahora también hace cosas",
    interactiva: "asistente-funciones",
    cambios: [
      { seccion: "General", texto: "Descarga los reportes oficiales: Safe Walk y Accidentes con fotos, Auditoría, Formato IT, Reporte general y Categorías." },
      { seccion: "General", texto: "Registra retardos, omisiones e incumplimientos: te muestra una tarjeta y se guarda solo cuando pulsas Confirmar." },
      { seccion: "General", texto: "Crea recordatorios en tu Kanban o en el de otra persona del equipo, también con Confirmar." },
      { seccion: "General", texto: "Al abrirlo ves tus pendientes de hoy, y Nueva consulta ya no borra la conversación anterior." },
    ],
  },
  {
    id: "2026-12-04-2",
    fecha: "2026-12-04",
    titulo: "Conoce a Darío, tu nuevo asistente",
    interactiva: "asistente",
    cambios: [
      { seccion: "General", texto: "Consulta datos al instante desde cualquier pantalla: personal, cursos, contratos, evaluaciones, hallazgos y Kanban." },
      { seccion: "General", texto: "Pídele gráficas, descargas a Excel o PDF, avisos listos para copiar o ir directo a otro módulo." },
      { seccion: "General", texto: "Muestra los pendientes del día al abrir, globos con avisos reales y conserva el chat al recargar." },
      { seccion: "General", texto: "Ves paso a paso qué consulta y te avisa cuando vencen contratos o hallazgos." },
    ],
  },
  {
    id: "2026-12-04",
    fecha: "2026-12-04",
    titulo: "Mejoras en Safe Walk y reportes",
    cambios: [
      { seccion: "Safe Walk", texto: "Al editar un hallazgo avanzas en 3 pasos cortos y puedes agregar, cambiar o borrar sus fotos." },
      { seccion: "Safe Walk", texto: "La lista es más limpia, muestra cuándo vence cada hallazgo y puedes ordenar cualquier columna." },
      { seccion: "Reports", texto: "Elige la semana con el mismo filtro que Estado y cambia de estado más rápido." },
    ],
  },
  {
    id: "2026-12-03",
    fecha: "2026-12-03",
    titulo: "Estrenamos nuevo diseño",
    cambios: [
      { seccion: "Diseño", texto: "El sistema tiene un diseño nuevo: más ordenado, más claro y más fácil de usar." },
      { seccion: "Diseño", texto: "Las pantallas cargan más rápido y responden mejor al trabajar." },
      { seccion: "Diseño", texto: "Las ventanas cambian de tamaño suavemente al agregar o quitar información, sin saltos." },
      { seccion: "Plantilla", texto: "Nuevo apartado Departamentos: abre uno para ver sus puestos y cuántas personas tiene cada puesto." },
      { seccion: "Plantilla", texto: "Al crear o editar un puesto eliges su tipo de evaluación: operativo, administrativo o jefe. Las evaluaciones nuevas de ese puesto usan ese formato." },
      { seccion: "General", texto: "Departamentos, áreas, jefes y evaluadores ahora se actualizan dentro del sistema, sin esperar una nueva versión. Al cambiar el nombre de un departamento, las personas y registros que lo tienen pasan al nombre nuevo." },
      { seccion: "General", texto: "Al evaluar, los evaluadores aparecen con su nombre como está en Plantilla." },
      { seccion: "General", texto: "Los puestos escritos con acento, como Jefe de Logística, ya reciben sus propios objetivos en la evaluación." },
    ],
  },
  {
    id: "2026-12-02-2",
    fecha: "2026-12-02",
    titulo: "Nuevo botón de acciones rápidas",
    cambios: [
      { seccion: "Menú", texto: "Arriba a la derecha hay un botón + con acciones rápidas: Nuevo empleado, Incidencias, Asignar cursos y los reportes. Funciona desde cualquier página, en computadora." },
      { seccion: "Plantilla", texto: "Actas, retardos, omisiones e incumplimientos ahora se registran con Incidencias del botón +: escribe el número de la persona, elige qué pasó y guarda." },
      { seccion: "Plantilla", texto: "Con Asignar cursos le das varios cursos a un puesto de una sola vez." },
      { seccion: "Plantilla", texto: "Al dar de alta un empleado, la ventana sigue abierta para registrar al siguiente." },
      { seccion: "Plantilla", texto: "Puestos y Cursos tienen su menú de acciones en cada fila para editar; los cambios de un puesto se guardan solos." },
      { seccion: "Plantilla", texto: "Pendientes ahora se comparte solo por correo." },
      { seccion: "General", texto: "Nombres, puestos, departamentos y cursos se ven con mayúscula inicial, más fáciles de leer." },
    ],
  },
  {
    id: "2026-12-02",
    fecha: "2026-12-02",
    titulo: "Todo desde el menú de Plantilla",
    cambios: [
      { seccion: "Plantilla", texto: "Recontratación ya no está en el menú: en Plantilla, abre Editar de un nuevo ingreso y usa Imprimir formato." },
      { seccion: "Plantilla", texto: "La Matriz de capacitación se abre desde el menú de cada persona en Plantilla y ahí mismo puedes descargar su PDF." },
      { seccion: "Plantilla", texto: "Evaluadas y Compromisos pasaron a Plantilla: abre Evaluaciones en el menú de cada persona y usa el filtro Con compromisos para ver quién tiene revisión." },
      { seccion: "Plantilla", texto: "Nuevas columnas de fin de contrato, evaluaciones y fecha de ingreso; elige cuáles ver con el botón Columnas." },
    ],
  },
  {
    id: "2026-12-01",
    fecha: "2026-12-01",
    titulo: "Cerrar hallazgos con fotos",
    cambios: [
      { seccion: "Safe Walk", texto: "En Fotos del recorrido, elige las fotos de la corrección y usa Cerrar hallazgo: quedan como su evidencia y el hallazgo se cierra." },
    ],
  },
  {
    id: "2026-11-30",
    fecha: "2026-11-30",
    titulo: "Fotos del recorrido",
    cambios: [
      { seccion: "Safe Walk", texto: "Nuevo Walk Capture en el menú: toma fotos del recorrido desde el celular, una tras otra." },
      { seccion: "Safe Walk", texto: "Las fotos se guardan aunque no haya señal y se suben solas cuando vuelve." },
      { seccion: "Safe Walk", texto: "En Safe Walk, la pestaña Fotos del recorrido te deja elegir fotos y crear el hallazgo con ellas." },
      { seccion: "Safe Walk", texto: "Ahora puedes cerrar o reabrir un hallazgo desde su menú, con su evidencia de cumplimiento." },
    ],
  },
  {
    id: "2026-11-28",
    fecha: "2026-11-28",
    titulo: "Captura rápida de cursos",
    cambios: [
      { seccion: "Plantilla", texto: "En Cargar cursos ahora puedes capturar varios empleados uno tras otro con fecha, curso, calificación y número." },
      { seccion: "Plantilla", texto: "Puedes ajustar la calificación directo en la lista antes de guardar, o seguir cargando por texto." },
    ],
  },
  {
    id: "2026-11-27",
    fecha: "2026-11-27",
    titulo: "Plantilla, Formato TE y PDF",
    cambios: [
      { seccion: "Plantilla", texto: "Nuevos Empleados se integró en Plantilla en una sola lista, con filtro de Nuevos ingresos." },
      { seccion: "Plantilla", texto: "Cada nuevo ingreso muestra Nuevo ingreso o Atención, y abre Seguimiento en su menú." },
      { seccion: "Plantilla", texto: "Cargar cursos, Incidencias y Pendientes ahora están en el menú lateral de Plantilla." },
      { seccion: "Plantilla", texto: "El número de empleado es obligatorio sin duplicados; al borrar se quita su seguimiento." },
      { seccion: "Formato TE", texto: "Nueva página en Herramientas para capturar el tiempo extra e imprimir su formato de autorización." },
      { seccion: "Formato TE", texto: "Teclea el número de empleado y se agrega solo; mientras capturas ves cómo queda cada hoja." },
      { seccion: "Reports", texto: "Descarga en PDF el reporte semanal de Safe Walk y Occupational Health, con fotos incluidas." },
    ],
  },
  {
    id: "2026-11-26",
    fecha: "2026-11-26",
    titulo: "Registros y nuevos indicadores",
    cambios: [
      { seccion: "Plantilla", texto: "Las incidencias, actas administrativas, incumplimientos, retardos y omisiones de marcaje de cada empleado ahora están en una sola página: Registros." },
      { seccion: "Plantilla", texto: "Ábrela con la opción Registros del menú de cada empleado y elige el apartado que necesitas." },
      { seccion: "Plantilla", texto: "La matriz de capacitación de cada empleado y la lista de cursos abren más rápido." },
      { seccion: "Exámenes", texto: "Al abrir el examen de un empleado desde el historial, se muestra al instante." },
      { seccion: "Safe Walk", texto: "Los hallazgos que pasaron su plazo sin cerrarse se marcan como Vencido." },
      { seccion: "Safe Walk", texto: "Con el botón Vencidos ves juntos todos los atrasados, de cualquier semana." },
      { seccion: "Indicators", texto: "Nueva página con los hallazgos de cada departamento y los accidentes de cada mes comparados con la meta." },
      { seccion: "General", texto: "En Apariencia, el espacio entre elementos ahora tiene dos opciones: Automática o Compacta." },
      { seccion: "General", texto: "Al restablecer Apariencia, el tema vuelve a Sistema." },
    ],
  },
  {
    id: "2026-11-25-2",
    fecha: "2026-11-25",
    titulo: "Categorías, empleados y reportes",
    cambios: [
      { seccion: "Categorías", texto: "La lista abre más rápido, también al regresar del detalle de una persona." },
      { seccion: "Categorías", texto: "En el detalle de una persona ves sus Criterios, Evaluaciones y Cursos por separado." },
      { seccion: "Categorías", texto: "En Criterios ves el examen y, si debe esperar para presentarlo otra vez, desde qué fecha puede hacerlo." },
      { seccion: "Categorías", texto: "El desempeño ya no se anota a mano: se toma de las evaluaciones." },
      { seccion: "Nuevos Empleados", texto: "Cada persona tiene un botón al final de su fila para editarla o borrarla." },
      { seccion: "Nuevos Empleados", texto: "Las calificaciones de los primeros tres meses se llenan solas, ya no se editan a mano." },
      { seccion: "Plantilla", texto: "Antes de descargar la Auditoría de curso o el Reporte general ves cuántos registros trae, y te avisamos cuando está listo." },
      { seccion: "Menú", texto: "Si cambias entre Capacitación y Seguridad e Higiene con algo sin guardar, te avisamos antes." },
    ],
  },
  {
    id: "2026-11-25",
    fecha: "2026-11-25",
    titulo: "Mejoras en Inicio y Plantilla",
    cambios: [
      { seccion: "Inicio", texto: "Ahora ves los retardos y las omisiones de marcaje de cada semana, por departamento y por persona." },
      { seccion: "Inicio", texto: "Las gráficas se pueden ver en pantalla completa." },
      { seccion: "Plantilla", texto: "Puedes registrar varios cursos a la vez copiando y pegando la lista." },
      { seccion: "Plantilla", texto: "Ahora puedes registrar las omisiones de marcaje de cada empleado." },
      { seccion: "Plantilla", texto: "Los cursos de las personas que ya no trabajan aquí siguen contando en los reportes." },
      { seccion: "Menú", texto: "DNC y Plan Anual ahora están dentro de Capacitación." },
    ],
  },
  {
    id: "2026-11-25",
    fecha: "2026-11-25",
    titulo: "Buscador en barra superior",
    cambios: [
      { seccion: "Búsqueda", texto: "Busca personas, cursos o registros con la lupa de la barra superior." },
      { seccion: "Búsqueda", texto: "Está en Plantilla, Categorías, Nuevos Empleados, Recontratación, Exámenes, Cumpleaños y Desempeño." },
    ],
  },
  {
    id: "2026-11-24",
    fecha: "2026-11-24",
    titulo: "Espacio de Seguridad e Higiene",
    cambios: [
      { seccion: "Safe Walk", texto: "Registra hallazgos de seguridad con foto, área, responsable y fecha límite, y dales seguimiento." },
      { seccion: "Safe Walk", texto: "Ve los hallazgos en tarjetas o en lista, amplía las fotos y cierra cada caso con la foto de la solución." },
      { seccion: "Occupational Health", texto: "Registra accidentes e incidentes con los datos de la persona, la atención médica y su seguimiento." },
      { seccion: "Occupational Health", texto: "Revisa los casos día por día en el calendario y consulta los indicadores de accidentes." },
      { seccion: "Menú", texto: "Si tienes acceso a los dos espacios, elige Capacitación o Seguridad e Higiene al entrar o desde el menú de tu cuenta." },
    ],
  },
  {
    id: "2026-11-23",
    fecha: "2026-11-23",
    titulo: "Mejor en computadora y tablet",
    cambios: [
      { seccion: "General", texto: "El sistema está pensado para usarse en computadora y tablet." },
      { seccion: "General", texto: "En celular algunas pantallas todavía pueden verse distintas o fallar; seguimos mejorándolas." },
    ],
  },
]

const VISTO_KEY = "changelog-visto"
const listeners = new Set<() => void>()
let abierto = false

function emit() {
  listeners.forEach(listener => listener())
}

export function subscribeChangelog(listener: () => void) {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

/** Hay una novedad que este navegador aún no ha abierto. */
export function hayNovedad(): boolean {
  const ultima = CHANGELOG[0]?.id
  if (!ultima) return false
  try {
    return window.localStorage.getItem(VISTO_KEY) !== ultima
  } catch {
    return false
  }
}

export function changelogAbierto(): boolean {
  return abierto
}

/** Abre la lista de novedades y la marca como vista. */
export function abrirChangelog() {
  abierto = true
  marcarChangelogVisto()
}

export function cerrarChangelog() {
  abierto = false
  emit()
}

export function marcarChangelogVisto() {
  const ultima = CHANGELOG[0]?.id
  try {
    if (ultima) window.localStorage.setItem(VISTO_KEY, ultima)
  } catch {
    // Sin almacenamiento: el aviso puede volver en la siguiente visita.
  }
  emit()
}
