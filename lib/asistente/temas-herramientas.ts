import { tokenizar } from "./guia-indexada"
import { CUMPLIMIENTO_PATH, DNC_PATH, EXAMENES_PATH, FORMATOS_PATH, HR_BIRTHDAYS_PATH, HR_DAILY_REPORT_PATH, HR_DASHBOARD_PATH, HR_DEPARTURE_REASONS_PATH, HR_EMPLOYEES_PATH, HR_LEAVE_PATH, HR_LOCKERS_PATH, HR_PAY_SCALE_PATH, HR_RECRUITMENT_INDICATORS_PATH, PLANTILLA_PATH, PLAN_ANUAL_PATH, PROMOCIONES_PATH } from "@/lib/workspace-paths"
import { DESEMPENO } from "@/lib/desempeno/presentation"
import { ASSIGNMENTS_PATH } from "@/lib/navigation"

/**
 * Herramientas por tema. En cada pregunta el asistente recibe solo las de los temas que tocan la
 * pregunta y la pantalla (más las de uso general), en lugar de todas: elige mejor y responde antes.
 * Si ningún tema coincide, recibe todas.
 */
interface Tema {
  id: string
  /** Prefijos de ruta donde el tema es el natural. */
  rutas: readonly string[]
  /** Palabras (sin acentos, minúsculas) que lo delatan en la pregunta o en lo que tiene abierto. */
  claves: readonly string[]
  herramientas: readonly string[]
}

/** Siempre disponibles: navegar, graficar, exportar, la guía, buscar persona, briefing diario y comparativo mensual. */
const GENERALES = ["navegar_o_sugerir_enlaces", "mostrar_grafica", "preparar_exportacion", "buscar_guia_sistema", "buscar_empleado", "resumen_mi_dia", "comparar_periodos"]

const TEMAS: readonly Tema[] = [
  {
    id: "plantilla",
    rutas: [HR_EMPLOYEES_PATH, PLANTILLA_PATH, HR_BIRTHDAYS_PATH, FORMATOS_PATH, "/formato-te", "/catalogos"],
    claves: ["plantilla", "empleado", "empleados", "personal", "contrato", "contratos", "prueba", "rg-rec-048", "turno", "turnos", "area", "areas",
      "departamento", "departamentos", "organizacion", "jefe", "cumpleanos", "aniversario", "aniversarios", "incidencia", "incidencias",
      "acta", "actas", "retardo", "retardos", "omision", "incumplimiento", "ficha", "historial", "datos", "revisar", "faltan", "huecos"],
    herramientas: ["resumen_plantilla", "historial_empleado", "explicar_persona", "seguimiento_contratos", "distribucion_personal",
      "consultar_organizacion", "aniversarios_laborales", "proximos_cumpleanos", "resumen_incidencias", "resumen_registros",
      "proponer_incidencia", "proponer_seguimiento_ingreso", "preparar_formato_recontratacion", "auditar_datos_incompletos", "revisar_datos", "comparar_departamentos"],
  },
  {
    id: "capacitacion",
    rutas: [HR_DASHBOARD_PATH, CUMPLIMIENTO_PATH, DNC_PATH, PLAN_ANUAL_PATH],
    claves: ["capacitacion", "curso", "cursos", "puesto", "puestos", "matriz", "aprobo", "aprobaron", "horas",
      "dnc", "necesidad", "plan", "anual", "programar", "grupo", "grupos", "impartir", "induccion", "eficacia", "reprobacion", "auditoria",
      "formato", "it", "categorias"],
    herramientas: ["resumen_capacitacion", "consultar_curso", "consultar_puesto", "capacitaciones_periodo", "diagnosticar_capacitacion",
      "descargar_reporte_capacitacion", "horas_capacitacion", "avance_plan_anual", "reporte_mensual_capacitacion", "eficacia_cursos",
      "induccion_nuevos_ingresos", "armar_grupos_curso", "sugerir_programacion", "resumen_dnc_plan", "consultar_dnc",
      "consultar_plan_anual", "brecha_dnc_plan", "comparar_departamentos", "redactar_aviso_jefe", "proponer_curso_empleado"],
  },
  {
    id: "desempeno",
    rutas: [DESEMPENO.routes.home, DESEMPENO.routes.pending, DESEMPENO.routes.objectives, DESEMPENO.routes.late, ASSIGNMENTS_PATH],
    claves: ["desempeno", "evaluacion", "evaluaciones", "evaluar", "evaluador", "evaluadores", "objetivo", "objetivos", "smart",
      "semestral", "semestrales", "compromisos", "compromiso", "firma", "fisico", "atrasado", "atrasados", "30", "60", "80", "nuevo", "ingreso"],
    herramientas: ["consultar_objetivos", "resumen_evaluaciones", "evaluaciones_nuevo_ingreso", "proponer_seguimiento_ingreso", "preparar_formato_recontratacion", "cumplimiento_evaluaciones",
      "resumen_compromisos", "redactar_aviso_jefe", "explicar_persona"],
  },
  {
    id: "promociones",
    rutas: [PROMOCIONES_PATH, EXAMENES_PATH],
    claves: ["promocion", "promociones", "categoria", "ascenso", "elegible", "elegibles", "examen", "examenes", "preguntas", "banco"],
    herramientas: ["resumen_examenes", "consultar_promociones", "elegibles_promocion", "cobertura_banco_examenes"],
  },
  {
    id: "seguridad",
    rutas: ["/ehs", "/recorrido", "/salud-ocupacional", HR_DASHBOARD_PATH, HR_LOCKERS_PATH],
    claves: ["seguridad", "higiene", "hallazgo", "hallazgos", "recorrido", "safe", "walk", "vencidos", "evidencia", "fotos", "bandeja",
      "accidente", "accidentes", "locker", "lockers", "uniforme", "uniformes", "talla", "tallas", "stock", "playera", "calzado"],
    herramientas: ["resumen_seguridad", "consultar_hallazgos", "descargar_reporte_seguridad", "resumen_semanal_seguridad",
      "estado_bandeja_recorrido", "hallazgos_sin_evidencia", "tendencia_seguridad", "consultar_lockers", "consultar_uniformes", "proponer_locker"],
  },
  {
    id: "kanban",
    rutas: ["/kanban", "/reclutamiento/actividades"],
    claves: ["kanban", "tarjeta", "tarjetas", "tarea", "tareas", "recordatorio", "recuerdame", "recuerdale", "agenda", "pendiente"],
    herramientas: ["resumen_kanban", "consultar_kanban", "proponer_recordatorio", "mover_tarjeta_kanban"],
  },
  {
    id: "reclutamiento",
    rutas: ["/reclutamiento", HR_RECRUITMENT_INDICATORS_PATH, HR_DEPARTURE_REASONS_PATH, HR_DAILY_REPORT_PATH, HR_PAY_SCALE_PATH, HR_LEAVE_PATH],
    claves: ["reclutamiento", "candidato", "candidatos", "entrevista", "vacante", "vacantes", "cobertura", "autorizados", "respaldo",
      "tabulador", "sueldo", "salario", "ruta", "rutas", "camion", "parada", "ingresos", "pauta", "reclutador", "ausentismo", "faltas",
      "asistencia", "diario", "ausencias", "vacaciones", "permiso", "permisos", "bajas", "baja", "motivos", "rotacion", "retencion",
      "indicadores", "contrataciones", "gana", "meta", "metas", "contratado", "contratados", "renuncia", "renuncias", "despido", "despidos", "rotacion", "autorizada", "excedida", "sobra", "incompleta", "autoriza", "autorizar", "rechaza", "rechazar", "solicita", "solicitar", "etapa", "documentos", "rechazado", "asistio", "presento"],
    herramientas: ["consultar_vacantes", "cobertura_puesto", "consultar_ingresos_ruta", "consultar_candidatos", "consultar_tabulador",
      "consultar_ausentismo", "consultar_ausencias", "indicadores_reclutador", "motivos_baja", "plantilla_autorizada", "proponer_candidato", "proponer_ausencia", "revisar_ausencia", "proponer_etapa"],
  },
]

/** Todas las herramientas con tema: para revisar que ninguna nueva quede fuera. */
export const HERRAMIENTAS_CON_TEMA = new Set([...GENERALES, ...TEMAS.flatMap(tema => tema.herramientas)])

/**
 * Nombres de las herramientas para esta pregunta: las generales y las de los temas con mejor
 * puntaje (la ruta vale 3, cada palabra 2), hasta 3 temas. `null` si ninguno coincide (van todas).
 */
export function herramientasDelTema(consulta: string, pathname: string): Set<string> | null {
  const tokens = new Set(tokenizar(consulta))
  const ruta = pathname.split("?")[0] || "/"
  const puntuados = TEMAS.map(tema => ({
    tema,
    puntos: (tema.rutas.some(r => ruta === r || ruta.startsWith(`${r}/`)) ? 3 : 0)
      + tema.claves.filter(clave => tokens.has(clave)).length * 2,
  })).filter(t => t.puntos > 0).sort((a, b) => b.puntos - a.puntos)
  if (!puntuados.length) return null
  const corte = puntuados[0].puntos / 2
  const elegidos = puntuados.filter(t => t.puntos >= corte).slice(0, 3)
  return new Set([...GENERALES, ...elegidos.flatMap(t => t.tema.herramientas)])
}
