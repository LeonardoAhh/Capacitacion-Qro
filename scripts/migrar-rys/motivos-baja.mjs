/**
 * Copia de rys a cp los motivos de baja (motivos_baja_indicador) → bajas.tipo_baja,
 * bajas.motivo_baja_id y el detalle (bajas.motivo, solo si cp no tenía uno).
 *   - Si la baja ya está en cp (mismo número y fecha), se le pone su motivo.
 *   - Si no, se crea con los datos de la baja en rys (tabla bajas); sin ellos se omite y se avisa.
 *   - Un motivo de rys que no está en el catálogo de cp se agrega desactivado, para no perderlo.
 * Se puede volver a correr. Corre antes supabase/migrations/202612101000_motivos_baja.sql y el
 * script de indicadores (reclutadores y bajas).
 *
 * Lee la URL de rys de rys/.env y la de cp y su llave de servicio de cp/.env.local. Falta solo
 * la llave de servicio de rys:  $env:RYS_SUPABASE_SERVICE_ROLE_KEY = "..."
 *
 * Uso:
 *   node scripts/migrar-rys/motivos-baja.mjs --dry-run
 *   node scripts/migrar-rys/motivos-baja.mjs
 */
import { existsSync, readFileSync } from "node:fs"
import { parseEnv } from "node:util"
import { createClient } from "@supabase/supabase-js"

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
// Sin acentos ni mayúsculas ni espacios dobles, como clave_catalogo() y rys.
const llave = (texto) => String(texto ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").trim().replace(/\s+/g, " ").toUpperCase()
const texto = (valor) => (typeof valor === "string" && valor.trim() && valor.trim() !== "-" ? valor.trim().replace(/\s+/g, " ") : null)
const numero = (valor) => String(valor ?? "").trim().replace(/^0+(?=\d)/, "")
// Fechas en "AAAA-MM-DD" o "DD/MM/AAAA" → "AAAA-MM-DD".
function iso(fecha) {
  const t = String(fecha ?? "").trim()
  const latina = t.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/)
  if (latina) return `${latina[3]}-${latina[2].padStart(2, "0")}-${latina[1].padStart(2, "0")}`
  return /^\d{4}-\d{2}-\d{2}/.test(t) ? t.slice(0, 10) : null
}
// Mismas equivalencias que rys (indicatorBajaType / findBajaType).
const TIPO_ALIAS = { "RESCISION DE CONTRATO": "BAJAS INVOLUNTARIAS", "BAJA INVOLUNTARIA": "BAJAS INVOLUNTARIAS" }
const llaveTipo = (tipo) => TIPO_ALIAS[llave(tipo)] ?? llave(tipo)

const [motivosRys, bajasRys, directorio, catalogo, bajasCp] = await Promise.all([
  leer(rys.from("motivos_baja_indicador").select("num_empleado, fecha_baja, tipo_baja, motivo_baja_estandarizado, motivo_baja"), "los motivos de rys"),
  leer(rys.from("bajas").select("num_empleado, nombre, area, seccion, puesto, turno, fecha_ingreso, fecha_baja, reclutador"), "las bajas de rys"),
  leer(rys.from("recruiter_directory").select("id, canonical_name, full_name, short_name, access_card_name, recruiter_aliases(alias)"), "el directorio de reclutadores"),
  leer(cp.from("motivos_baja").select("id, tipo, motivo, orden"), "el catálogo de cp"),
  leer(cp.from("bajas").select("id, numero, fecha_baja, motivo"), "las bajas de cp"),
])

const porNombre = new Map()
for (const r of directorio) {
  for (const n of [r.canonical_name, r.full_name, r.short_name, r.access_card_name, ...(r.recruiter_aliases ?? []).map(a => a.alias)]) if (n) porNombre.set(llave(n), r.id)
}
const reclutadoresCp = new Set((await leer(cp.from("reclutadores").select("id"), "los reclutadores de cp")).map(r => r.id))
const reclutadorDe = (nombre) => { const id = nombre ? porNombre.get(llave(nombre)) : null; return id && reclutadoresCp.has(id) ? id : null }

const tipoCatalogo = new Map(catalogo.map(m => [llave(m.tipo), m.tipo]))
const motivoCatalogo = new Map(catalogo.map(m => [`${llave(m.tipo)}|${llave(m.motivo)}`, m]))
const bajaCp = new Map(bajasCp.map(b => [`${numero(b.numero)}|${b.fecha_baja}`, b]))
const bajaRys = new Map(bajasRys.map(b => [`${numero(b.num_empleado)}|${iso(b.fecha_baja)}`, b]))

const nuevosMotivos = new Map()
const actualizar = []
const crear = []
const sinDatos = []
for (const m of motivosRys) {
  const fecha = iso(m.fecha_baja)
  const tipo = tipoCatalogo.get(llaveTipo(m.tipo_baja)) ?? texto(m.tipo_baja)
  const estandar = texto(m.motivo_baja_estandarizado)
  let motivoKey = null
  if (tipo && estandar) {
    motivoKey = `${llave(tipo)}|${llave(estandar)}`
    if (!motivoCatalogo.has(motivoKey)) nuevosMotivos.set(motivoKey, { tipo, motivo: estandar })
  }
  const registro = { clave: `${numero(m.num_empleado)}|${fecha}`, tipo, motivoKey, detalle: texto(m.motivo_baja) }
  const existente = bajaCp.get(registro.clave)
  if (existente) { actualizar.push({ ...registro, id: existente.id, detalleCp: existente.motivo }); continue }
  const origen = bajaRys.get(registro.clave)
  if (!origen?.nombre || !fecha) { sinDatos.push(numero(m.num_empleado)); continue }
  crear.push({ ...registro, origen, fecha })
}

console.log(`Motivos en rys: ${motivosRys.length}. Bajas que ya están en cp: ${actualizar.length}. Por crear: ${crear.length}. Motivos nuevos para el catálogo (desactivados): ${nuevosMotivos.size}.`)
if (nuevosMotivos.size) console.log(`  ${[...nuevosMotivos.values()].map(m => `${m.tipo} / ${m.motivo}`).join("\n  ")}`)
if (sinDatos.length) console.log(`Sin la baja en rys (no se copian): ${sinDatos.join(", ")}`)
if (DRY_RUN) process.exit(0)

let orden = Math.max(0, ...catalogo.map(m => m.orden))
for (const [key, m] of nuevosMotivos) {
  const { data, error } = await cp.from("motivos_baja").insert({ ...m, orden: ++orden, activo: false }).select("id, tipo, motivo, orden").single()
  if (error) throw new Error(`No se agregó el motivo ${m.motivo}: ${error.message}`)
  motivoCatalogo.set(key, data)
}
const motivoId = (key) => (key ? motivoCatalogo.get(key)?.id ?? null : null)

for (const r of actualizar) {
  const cambios = { tipo_baja: r.tipo, motivo_baja_id: motivoId(r.motivoKey), ...(r.detalleCp ? {} : { motivo: r.detalle }) }
  const { error } = await cp.from("bajas").update(cambios).eq("id", r.id)
  if (error) throw new Error(`No se actualizó la baja ${r.clave}: ${error.message}`)
}
if (crear.length) {
  const { error } = await cp.from("bajas").insert(crear.map(r => ({
    numero: numero(r.origen.num_empleado), nombre: r.origen.nombre, departamento: r.origen.area ?? null, area: r.origen.seccion ?? null,
    puesto: r.origen.puesto ?? null, turno: r.origen.turno ?? null, fecha_ingreso: iso(r.origen.fecha_ingreso), fecha_baja: r.fecha,
    motivo: r.detalle, reclutador_id: reclutadorDe(r.origen.reclutador), registrada_por: null,
    tipo_baja: r.tipo, motivo_baja_id: motivoId(r.motivoKey),
  })))
  if (error) throw new Error(`No se crearon las bajas: ${error.message}`)
}
console.log(`Bajas con motivo: ${actualizar.length} actualizadas y ${crear.length} creadas. Listo.`)
