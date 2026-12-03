import type { CatalogoOrganizacional } from "./organizacion-base"

/** Departamento → sus áreas y puestos (catálogo leído de la base, CatalogoOrganizacional.jerarquia). */
export interface CatalogoJerarquia {
  [departamento: string]: {
    areas: string[];
    puestos: string[];
  }
}

/** Normaliza un puesto para comparar (mayúsculas, sin acentos, espacios sencillos). */
export function clavePuesto(puesto: string): string {
  return puesto
    .toUpperCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .trim()
}

export const DEPARTAMENTO_SIN_ASIGNAR = "SIN DEPARTAMENTO"

// Mapa puesto → departamento de cada catálogo leído de la base; se arma una vez por catálogo.
const puestoADepartamentoDe = new WeakMap<CatalogoOrganizacional, Record<string, string>>()

function mapaDe(catalogo: CatalogoOrganizacional): Record<string, string> {
  let map = puestoADepartamentoDe.get(catalogo)
  if (!map) {
    map = {}
    for (const [departamento, { puestos }] of Object.entries(catalogo.jerarquia)) {
      for (const p of puestos) map[clavePuesto(p)] = departamento
    }
    puestoADepartamentoDe.set(catalogo, map)
  }
  return map
}

/**
 * Devuelve el departamento de un puesto según el catálogo leído de la base.
 * Si el puesto no está, devuelve `DEPARTAMENTO_SIN_ASIGNAR`.
 */
export function getDepartamentoByPuesto(puesto: string | null | undefined, catalogo: CatalogoOrganizacional): string {
  if (!puesto) return DEPARTAMENTO_SIN_ASIGNAR
  return mapaDe(catalogo)[clavePuesto(puesto)] ?? DEPARTAMENTO_SIN_ASIGNAR
}

/**
 * Normaliza un nombre de departamento para comparación tolerante a
 * acentos, mayúsculas y espacios sobrantes.
 */
export function normalizeDepartamento(value: string | null | undefined): string {
  return (value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase()
}

/**
 * Llave del catálogo que corresponde a un departamento escrito con o sin acentos
 * ("LOGISTICA" → "LOGÍSTICA"); undefined si no está.
 */
export function departamentoEn(catalogo: Record<string, unknown>, nombre: string | null | undefined): string | undefined {
  if (!nombre) return undefined
  if (nombre in catalogo) return nombre
  const objetivo = normalizeDepartamento(nombre)
  return Object.keys(catalogo).find(llave => normalizeDepartamento(llave) === objetivo)
}
