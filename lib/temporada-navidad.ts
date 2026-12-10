import type { SupabaseClient } from "@supabase/supabase-js"

/** Día del año sin año: la temporada se repite cada diciembre. */
export interface DiaMes {
  mes: number
  dia: number
}

const valor = ({ mes, dia }: DiaMes) => mes * 100 + dia

/** ¿`hoy` (AAAA-MM-DD) cae en la temporada? Si el fin es antes que el inicio, cruza el año. */
export function enTemporada(hoy: string, inicio: DiaMes, fin: DiaMes): boolean {
  const actual = Number(hoy.slice(5, 7)) * 100 + Number(hoy.slice(8, 10))
  return valor(inicio) <= valor(fin)
    ? actual >= valor(inicio) && actual <= valor(fin)
    : actual >= valor(inicio) || actual <= valor(fin)
}

/** Lee las fechas de Catálogos › Parámetros; las puede leer también el login, sin sesión. */
export async function leerTemporadaNavidad(cliente: SupabaseClient): Promise<{ inicio: DiaMes; fin: DiaMes }> {
  const { data, error } = await cliente.from("parametros_reclutamiento").select("clave, valor").in("clave", ["navidad_inicio", "navidad_fin"])
  if (error) throw error
  const valores = new Map((data ?? []).map(fila => [fila.clave as string, fila.valor as DiaMes]))
  const inicio = valores.get("navidad_inicio")
  const fin = valores.get("navidad_fin")
  if (!inicio || !fin) throw new Error("Faltan las fechas de la temporada navideña en la base")
  return { inicio, fin }
}

// Comprobación rápida de los cruces de año (corre al importar en desarrollo).
if (process.env.NODE_ENV === "development") {
  const dic1 = { mes: 12, dia: 1 }, ene6 = { mes: 1, dia: 6 }
  console.assert(enTemporada("2026-12-24", dic1, ene6) && enTemporada("2027-01-06", dic1, ene6), "temporada: dentro")
  console.assert(!enTemporada("2026-11-30", dic1, ene6) && !enTemporada("2027-01-07", dic1, ene6), "temporada: fuera")
}
