import { supabase } from "@/lib/supabase/client"
import { fetchAllRows } from "@/lib/supabase/fetchAll"
import { mesAnterior, type Ingreso, type Meta } from "@/lib/reclutamiento/indicadores"
import { cargarReclutadores, type Reclutador } from "@/lib/reclutamiento/reclutadores"

/** Ingresos de un mes y del anterior (empleados vigentes y bajas), con el catálogo y las metas. */
export async function cargarIndicadores(mes: string): Promise<{ ingresos: Ingreso[]; reclutadores: Reclutador[]; metas: Meta[] }> {
  const desde = `${mesAnterior(mes)}-01`
  const [anio, numero] = mes.split("-").map(Number)
  const hasta = new Date(anio, numero, 0).getDate()
  const fin = `${mes}-${String(hasta).padStart(2, "0")}`

  const [empleados, bajas, reclutadores, metas] = await Promise.all([
    fetchAllRows<{ numero: string | null; nombre: string; fecha_ingreso: string; reclutador_id: string | null }>((from, to) =>
      supabase.from("employees").select("numero, nombre, fecha_ingreso, reclutador_id")
        .gte("fecha_ingreso", desde).lte("fecha_ingreso", fin).range(from, to)),
    fetchAllRows<{ numero: string | null; nombre: string; fecha_ingreso: string; reclutador_id: string | null; fecha_baja: string }>((from, to) =>
      supabase.from("bajas").select("numero, nombre, fecha_ingreso, reclutador_id, fecha_baja")
        .gte("fecha_ingreso", desde).lte("fecha_ingreso", fin).range(from, to)),
    cargarReclutadores(),
    supabase.from("metas_reclutamiento").select("desde, meta_mensual, meta_semanal"),
  ])
  if (metas.error) throw metas.error

  return {
    ingresos: [...empleados.map(e => ({ ...e, fecha_baja: null })), ...bajas],
    reclutadores,
    metas: (metas.data ?? []) as Meta[],
  }
}
