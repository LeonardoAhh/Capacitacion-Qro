/**
 * Copia de rys a cp lo que usan los indicadores del reclutador:
 *   1. El directorio de reclutadores → reclutadores (mismo id).
 *   2. El reclutador de cada empleado con ingreso desde 2026 → employees.reclutador_id (por número;
 *      no pisa uno ya asignado en cp).
 *   3. Las bajas con ingreso desde 2026 → bajas (no repite una baja ya copiada: mismo número y fecha).
 * Corre primero supabase/migrations/202612091800_indicadores_reclutamiento.sql en cp.
 *
 * Lee la URL de rys de rys/.env y la de cp y su llave de servicio de cp/.env.local. Falta solo
 * la llave de servicio de rys:  $env:RYS_SUPABASE_SERVICE_ROLE_KEY = "..."
 *
 * Uso:
 *   node scripts/migrar-rys/indicadores.mjs --dry-run
 *   node scripts/migrar-rys/indicadores.mjs
 */
import { existsSync, readFileSync } from "node:fs"
import { parseEnv } from "node:util"
import { createClient } from "@supabase/supabase-js"

const DESDE = "2026-01-01"
const DRY_RUN = process.argv.includes("--dry-run")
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

const leer = async (consulta, que) => {
  const { data, error } = await consulta
  if (error) throw new Error(`No se pudo leer ${que}: ${error.message}`)
  return data ?? []
}

// Mismo criterio que rys (normalizeRecruiterName / findTeamMember).
const llave = (texto) => String(texto ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").trim().replace(/\s+/g, " ").toUpperCase()
// Fechas en "AAAA-MM-DD" o "DD/MM/AAAA" → "AAAA-MM-DD".
function iso(fecha) {
  const texto = String(fecha ?? "").trim()
  const latina = texto.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/)
  if (latina) return `${latina[3]}-${latina[2].padStart(2, "0")}-${latina[1].padStart(2, "0")}`
  return /^\d{4}-\d{2}-\d{2}/.test(texto) ? texto.slice(0, 10) : null
}

const directorio = await leer(rys.from("recruiter_directory")
  .select("id, canonical_name, full_name, short_name, access_card_name, active, archived_at, include_in_metrics, recruiter_aliases(alias)"), "el directorio de reclutadores")
const porNombre = new Map()
for (const r of directorio) {
  for (const nombre of [r.canonical_name, r.full_name, r.short_name, r.access_card_name, ...(r.recruiter_aliases ?? []).map(a => a.alias)]) {
    if (nombre) porNombre.set(llave(nombre), r.id)
  }
}
const reclutadorDe = (nombre) => (nombre ? porNombre.get(llave(nombre)) ?? null : null)

const empleados = (await leer(rys.from("empleados").select("num_empleado, reclutador, fecha_ingreso"), "los empleados"))
  .filter(e => (iso(e.fecha_ingreso) ?? "") >= DESDE && e.num_empleado && e.reclutador)
const bajas = (await leer(rys.from("bajas").select("num_empleado, nombre, area, seccion, puesto, turno, fecha_ingreso, fecha_baja, motivo_baja, reclutador"), "las bajas"))
  .filter(b => (iso(b.fecha_ingreso) ?? "") >= DESDE && iso(b.fecha_baja))

const sinReclutador = new Set([...empleados, ...bajas].filter(f => f.reclutador && !reclutadorDe(f.reclutador)).map(f => f.reclutador.trim()))
console.log(`Reclutadores: ${directorio.length}. Empleados con reclutador desde ${DESDE}: ${empleados.length}. Bajas: ${bajas.length}.`)
if (sinReclutador.size) console.log(`Nombres de reclutador sin coincidencia en el directorio (quedan sin reclutador): ${[...sinReclutador].join(", ")}`)
if (DRY_RUN) process.exit(0)

const { error: errorCatalogo } = await cp.from("reclutadores").upsert(directorio.map(r => ({
  id: r.id, nombre: r.full_name.trim(), nombre_corto: r.short_name.trim(),
  en_metricas: r.include_in_metrics, activo: r.active && !r.archived_at,
})), { onConflict: "id" })
if (errorCatalogo) throw new Error(`No se copiaron los reclutadores: ${errorCatalogo.message}`)
console.log(`Reclutadores copiados: ${directorio.length}.`)

let asignados = 0
for (const empleado of empleados) {
  const reclutadorId = reclutadorDe(empleado.reclutador)
  if (!reclutadorId) continue
  const { data, error } = await cp.from("employees").update({ reclutador_id: reclutadorId })
    .eq("numero", String(empleado.num_empleado).trim()).is("reclutador_id", null).select("id")
  if (error) throw new Error(`No se asignó el reclutador de ${empleado.num_empleado}: ${error.message}`)
  asignados += data.length
}
console.log(`Empleados de cp con reclutador asignado: ${asignados} (los que no están en Plantilla de cp se omiten).`)

const yaCopiadas = new Set((await leer(cp.from("bajas").select("numero, fecha_baja"), "las bajas de cp")).map(b => `${b.numero}|${b.fecha_baja}`))
const nuevas = bajas.filter(b => !yaCopiadas.has(`${String(b.num_empleado).trim()}|${iso(b.fecha_baja)}`)).map(b => ({
  numero: String(b.num_empleado).trim(), nombre: b.nombre, departamento: b.area ?? null, area: b.seccion ?? null,
  puesto: b.puesto ?? null, turno: b.turno ?? null, fecha_ingreso: iso(b.fecha_ingreso), fecha_baja: iso(b.fecha_baja),
  motivo: b.motivo_baja ?? null, reclutador_id: reclutadorDe(b.reclutador), registrada_por: null,
}))
if (nuevas.length) {
  const { error } = await cp.from("bajas").insert(nuevas)
  if (error) throw new Error(`No se copiaron las bajas: ${error.message}`)
}
console.log(`Bajas copiadas: ${nuevas.length}. Listo.`)
