import { PLAN_ANUAL_PATH } from "@/lib/workspace-paths"
/**
 * Rutas y años del Plan Anual. Sin dependencias de datos: lo usan también las
 * páginas del servidor para validar el año de la URL.
 */
export const PLAN_YEAR_MIN = 2000
export const PLAN_YEAR_MAX = 2100

/** Año válido para el plan (p. ej. el de una URL); null si no lo es. */
export function anioPlan(value: string | undefined): number | null {
  const anio = Number(value)
  return Number.isInteger(anio) && anio >= PLAN_YEAR_MIN && anio <= PLAN_YEAR_MAX ? anio : null
}

/** Sin repetidos, dentro del rango y del más reciente al más antiguo. */
function ordenarAnios(anios: number[]): number[] {
  return [...new Set(anios)]
    .filter(anio => anio >= PLAN_YEAR_MIN && anio <= PLAN_YEAR_MAX)
    .sort((left, right) => right - left)
}

/** Opciones del filtro Año: solo años con datos, más el visible para que nunca quede vacío. */
export function aniosConDatos(visible: number, conDatos: number[]): number[] {
  return ordenarAnios([visible, ...conDatos])
}

/** Años donde se puede abrir un registro nuevo: el visible, el actual y el siguiente. */
export function aniosParaCrear(visible: number): number[] {
  const actual = new Date().getFullYear()
  return ordenarAnios([visible, actual, actual + 1])
}

/** Año al entrar: el actual si tiene datos; si no, el más reciente con datos. */
export function anioInicial(actual: number, conDatos: number[]): number {
  return conDatos.length === 0 || conDatos.includes(actual) ? actual : Math.max(...conDatos)
}

/** Mes válido (1 a 12); null si no lo es. */
export function mesPlan(value: string | undefined): number | null {
  const mes = Number(value)
  return Number.isInteger(mes) && mes >= 1 && mes <= 12 ? mes : null
}

/** Plan en un año y mes: a donde se vuelve desde sus páginas de captura. */
export function rutaPlan(anio: number, mes?: number): string {
  return `${PLAN_ANUAL_PATH}?anio=${anio}${mes ? `&mes=${mes}` : ""}`
}

export const rutaCursosFijos = (anio: number) => `${PLAN_ANUAL_PATH}/cursos-fijos/${anio}`
export const rutaImportarDnc = (anio: number) => `${PLAN_ANUAL_PATH}/importar-dnc/${anio}`
