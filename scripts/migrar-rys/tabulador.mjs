/**
 * Copia de rys a cp el tabulador de sueldos (private_app_datasets: salary_union y salary_non_union)
 * → tabulador_sueldos, con el año que traen las columnas ("SUELDO MENSUAL 2026"). Los montos se
 * guardan tal cual ("$15,299.58" → 15299.58). Si cp ya tiene ese año, no copia nada (pásale
 * --reemplazar para borrar ese año en cp y volver a copiarlo).
 * Corre primero supabase/migrations/202612100900_tabulador.sql en cp.
 *
 * Lee la URL de rys de rys/.env y la de cp y su llave de servicio de cp/.env.local. Falta solo
 * la llave de servicio de rys:  $env:RYS_SUPABASE_SERVICE_ROLE_KEY = "..."
 *
 * Uso:
 *   node scripts/migrar-rys/tabulador.mjs --dry-run
 *   node scripts/migrar-rys/tabulador.mjs
 */
import { existsSync, readFileSync } from "node:fs"
import { parseEnv } from "node:util"
import { createClient } from "@supabase/supabase-js"

const DRY_RUN = process.argv.includes("--dry-run")
const REEMPLAZAR = process.argv.includes("--reemplazar")
const leerEnv = (ruta) => (existsSync(ruta) ? parseEnv(readFileSync(ruta, "utf8")) : {})
const cpEnv = leerEnv(new URL("../../.env.local", import.meta.url))
const rysEnv = leerEnv(new URL("../../../rys/.env", import.meta.url))
const requerida = (nombre, valor) => {
  if (!valor) throw new Error(`Falta ${nombre}. Defínela en la terminal antes de correr el script.`)
  return valor
}
const rysUrl = requerida("RYS_SUPABASE_URL", process.env.RYS_SUPABASE_URL ?? rysEnv.SUPABASE_URL ?? rysEnv.VITE_SUPABASE_URL)
const cpUrl = requerida("SUPABASE_URL", process.env.SUPABASE_URL ?? cpEnv.NEXT_PUBLIC_SUPABASE_URL)
if (rysUrl === cpUrl) throw new Error("Origen y destino son la misma base; revisa las URLs.")
const opciones = { auth: { persistSession: false } }
const rys = createClient(rysUrl, requerida("RYS_SUPABASE_SERVICE_ROLE_KEY", process.env.RYS_SUPABASE_SERVICE_ROLE_KEY), opciones)
const cp = createClient(cpUrl, requerida("SUPABASE_SERVICE_ROLE_KEY", process.env.SUPABASE_SERVICE_ROLE_KEY ?? cpEnv.SUPABASE_SERVICE_ROLE_KEY), opciones)

const TIPOS = { salary_union: "sindicalizado", salary_non_union: "no_sindicalizado" }
const { data: datasets, error } = await rys.from("private_app_datasets").select("id, payload").in("id", Object.keys(TIPOS))
if (error) throw new Error(`No se pudo leer el tabulador de rys: ${error.message}`)

const texto = (valor) => String(valor ?? "").trim().replace(/\s+/g, " ")
/** "$15,299.58" → 15299.58; vacío o ilegible → null. */
const monto = (valor) => {
  const limpio = texto(valor).replace(/[$,\s]/g, "")
  return /^\d+(\.\d+)?$/.test(limpio) ? Number(limpio) : null
}
/** Valor y año de la primera columna que empieza con alguno de los nombres ("SUELDO DIARIO 2026"). */
const columna = (fila, nombres) => {
  for (const [llave, valor] of Object.entries(fila)) {
    const coincide = nombres.find(n => texto(llave).toUpperCase().startsWith(n))
    if (coincide) return { valor, anio: Number(texto(llave).match(/(\d{4})$/)?.[1]) || null }
  }
  return { valor: null, anio: null }
}

const filas = []
const problemas = []
for (const { id, payload } of datasets ?? []) {
  if (!Array.isArray(payload)) { problemas.push(`${id}: no es una lista`); continue }
  payload.forEach((fila, i) => {
    const diario = columna(fila, ["SALARIO DIARIO", "SUELDO DIARIO"])
    const mensual = columna(fila, ["SUELDO MENSUAL"])
    const registro = {
      anio: diario.anio ?? mensual.anio, tipo: TIPOS[id], area: texto(fila["ÁREA"]), puesto: texto(fila.PUESTO),
      sueldo_diario: monto(diario.valor), sueldo_mensual: monto(mensual.valor),
    }
    const falta = Object.entries(registro).filter(([, v]) => v === null || v === "").map(([k]) => k)
    if (falta.length) problemas.push(`${id} renglón ${i + 1}: falta ${falta.join(", ")}`)
    else filas.push(registro)
  })
}

const anios = [...new Set(filas.map(f => f.anio))]
console.log(`Puestos: ${filas.length} (${filas.filter(f => f.tipo === "sindicalizado").length} sindicalizados). Año(s): ${anios.join(", ")}.`)
if (problemas.length) {
  console.log(`No se copian por datos incompletos:\n  ${problemas.join("\n  ")}`)
  throw new Error("Corrige esos renglones en rys o avísame antes de copiar.")
}
const repetidos = filas.filter((f, i) => filas.findIndex(o => o.anio === f.anio && o.tipo === f.tipo
  && o.area.toUpperCase() === f.area.toUpperCase() && o.puesto.toUpperCase() === f.puesto.toUpperCase()) !== i)
if (repetidos.length) throw new Error(`Puestos repetidos en la misma área: ${repetidos.map(f => `${f.area} / ${f.puesto}`).join("; ")}`)
if (DRY_RUN) process.exit(0)

const { count, error: errorConteo } = await cp.from("tabulador_sueldos").select("id", { count: "exact", head: true }).in("anio", anios)
if (errorConteo) throw new Error(`No se pudo revisar cp: ${errorConteo.message}`)
if (count && !REEMPLAZAR) throw new Error(`cp ya tiene ${count} puestos de ${anios.join(", ")}. Para reemplazarlos, corre con --reemplazar.`)
if (count) {
  const { error: errorBorrar } = await cp.from("tabulador_sueldos").delete().in("anio", anios)
  if (errorBorrar) throw new Error(`No se pudo reemplazar: ${errorBorrar.message}`)
}
const { error: errorInsertar } = await cp.from("tabulador_sueldos").insert(filas)
if (errorInsertar) throw new Error(`No se copió el tabulador: ${errorInsertar.message}`)
console.log(`Tabulador copiado: ${filas.length} puestos. Listo.`)
