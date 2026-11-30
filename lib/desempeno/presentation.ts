/** Shared vocabulary and routes for the evaluation workflow. */
export const DESEMPENO = {
  title: "Evaluación de Desempeño",
  /** Para espacios angostos (marca de la barra lateral del evaluador). */
  shortTitle: "Desempeño",
  pages: {
    evaluation: { title: "Evaluar", description: "Busca un empleado, revisa el periodo asignado y completa su evaluación." },
    pending: { title: "Por evaluar", description: "Consulta las evaluaciones pendientes por departamento y tipo de periodo." },
    saved: { title: "Evaluadas", description: "Revisa e imprime las evaluaciones guardadas por empleado." },
    objectives: { title: "Objetivos", description: "Consulta los objetivos SMART de cada puesto." },
  },
  routes: {
    home: "/desempeno",
    saved: "/evaluadas",
    objectives: "/objetivos",
    pending: "/pendientes",
    late: "/regularizacion",
  },
  search: {
    title: "Buscar empleado",
    help: "Escribe al menos dos caracteres para ver sugerencias.",
    placeholder: "Buscar por número o nombre…",
    label: "Número o nombre del empleado",
    clear: "Limpiar búsqueda",
    empty: "Sin coincidencias",
    period: "Periodo de evaluación",
  },
  modes: { semestrales: "Semestral", mensuales: "Mensual" },
  sections: {
    objetivos: "Cumplimiento de Objetivos",
    cumplimiento: "Cumplimiento de Responsabilidades",
    competencias: "Competencias Blandas",
    compromisos: "Compromisos y observaciones",
  },
  instructions: "La evaluación está integrada por tres partes: objetivos SMART del puesto, cumplimiento de responsabilidades con información de RH y SGI, y competencias evaluadas por el jefe inmediato.",
  descriptions: {
    objetivos: "Sin importar cómo se exprese el resultado, cada objetivo debe evaluarse con un porcentaje de cumplimiento entre 1% y 100% para considerarse válido.",
    cumplimiento: "Algunos datos de esta sección son prellenados por el sistema.",
    competencias: "Escala de evaluación: 0, competencia no demostrada; 1, aplicación ocasional; 2, aplicación intermitente; 3, aplicación frecuente; 4, totalmente integrado en el desempeño cotidiano.",
    compromisos: "Describe los compromisos y planes de acción acordados para fortalecer los factores que obtuvieron una menor calificación.",
  },
  fields: {
    employeeNumber: "Número empleado",
    name: "Nombre",
    position: "Puesto del evaluado",
    evaluator: "Evaluador",
    commitments: "Compromisos / Acuerdos",
    reviewDate: "Fecha de revisión",
    observations: "Observaciones",
  },
  actions: { save: "Guardar evaluación", next: "Siguiente", back: "Atrás", edit: "Capturar", guide: "Guía" },
} as const

/** Pasos del asistente de evaluación, en orden (formulario y guía del evaluador). */
export const EVALUATION_STEPS = ["Datos", "Objetivos", "Responsabilidades", "Competencias", "Revisión"] as const

export const EVALUATION_WEIGHTS = { objetivos: 0.4, cumplimiento: 0.3, competencias: 0.3 } as const

const peso = (valor: number) => `Vale ${valor * 100}%.`

/** Instrucción de cada paso, en el orden de EVALUATION_STEPS (ayuda del paso y lectores de pantalla). */
export const EVALUATION_STEP_HELP = [
  "Verifica los datos y elige al evaluador.",
  `${peso(EVALUATION_WEIGHTS.objetivos)} Captura de 0 a 100% o marca No aplica.`,
  `${peso(EVALUATION_WEIGHTS.cumplimiento)} Captura el porcentaje o marca No aplica.`,
  `${peso(EVALUATION_WEIGHTS.competencias)} Califica del 0 al 4 cada competencia.`,
  "Confirma la calificación y registra acuerdos si aplican.",
] as const

export const SEARCH_OPTIONS = { minLength: 2, debounceMs: 300 } as const
