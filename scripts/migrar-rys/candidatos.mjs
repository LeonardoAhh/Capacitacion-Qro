/**
 * Copia de rys a cp los candidatos que aplicaron desde 2026 → candidatos (mismo id, así se puede
 * volver a correr sin duplicar) y el nombre de cada reclutador en el pase de entrevista →
 * reclutadores.nombre_pase.
 * Corre primero supabase/migrations/202612091900_candidatos.sql en cp y el script de indicadores
 * (copia el catálogo de reclutadores).
 *
 * Lee la URL de rys de rys/.env y la de cp y su llave de servicio de cp/.env.local. Falta solo
 * la llave de servicio de rys:  $env:RYS_SUPABASE_SERVICE_ROLE_KEY = "..."
 *
 * Uso:
 *   node scripts/migrar-rys/candidatos.mjs --dry-run
 *   node scripts/migrar-rys/candidatos.mjs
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
const texto = (valor) => (typeof valor === "string" && valor.trim() ? valor.trim() : null)
// Fecha civil de México de un timestamp o de un "AAAA-MM-DD".
const fechaMx = (valor) => {
  if (!valor) return null
  if (/^\d{4}-\d{2}-\d{2}$/.test(valor)) return valor
  const fecha = new Date(valor)
  return Number.isNaN(fecha.getTime()) ? null : fecha.toLocaleDateString("en-CA", { timeZone: "America/Mexico_City" })
}
// Etapas retiradas en rys (normalizeCandidateStatus).
const ETAPAS = new Set(["entrevista", "entrega_documentos", "faltan_documentos", "feedback_pendiente", "contratado", "rechazado", "no_asistio", "baja"])
const LEGADAS = { aplico: "entrevista", revision: "entrevista", entrevista_1: "entrevista", entrevista_2: "entrevista", oferta: "entrega_documentos" }
const etapa = (valor) => {
  const clave = String(valor ?? "").trim().toLowerCase()
  return ETAPAS.has(clave) ? clave : LEGADAS[clave] ?? "entrevista"
}

const directorio = await leer(rys.from("recruiter_directory")
  .select("id, canonical_name, full_name, short_name, access_card_name, recruiter_aliases(alias)"), "el directorio de reclutadores")
const porNombre = new Map()
for (const r of directorio) {
  for (const nombre of [r.canonical_name, r.full_name, r.short_name, r.access_card_name, ...(r.recruiter_aliases ?? []).map(a => a.alias)]) {
    if (nombre) porNombre.set(llave(nombre), r.id)
  }
}
const reclutadorDe = (nombre) => (nombre ? porNombre.get(llave(nombre)) ?? null : null)

const candidatos = (await leer(rys.from("candidates")
  .select("id, nombre, telefono, email, source, puesto, area, seccion, status, reclutador, fecha_aplicacion, fecha_cita, fecha_contratacion, employee_num"), "los candidatos"))
  .filter(c => (fechaMx(c.fecha_aplicacion) ?? "") >= DESDE)

const sinReclutador = new Set(candidatos.filter(c => c.reclutador && !reclutadorDe(c.reclutador)).map(c => c.reclutador.trim()))
console.log(`Candidatos con aplicación desde ${DESDE}: ${candidatos.length}. Reclutadores: ${directorio.length}.`)
if (sinReclutador.size) console.log(`Nombres de reclutador sin coincidencia en el directorio (quedan sin reclutador): ${[...sinReclutador].join(", ")}`)
if (DRY_RUN) process.exit(0)

let pases = 0
for (const r of directorio) {
  if (!texto(r.access_card_name)) continue
  const { data, error } = await cp.from("reclutadores").update({ nombre_pase: r.access_card_name.trim() }).eq("id", r.id).select("id")
  if (error) throw new Error(`No se copió el nombre del pase de ${r.short_name}: ${error.message}`)
  pases += data.length
}
console.log(`Reclutadores con nombre de pase: ${pases} (los que no están en cp se omiten; corre antes indicadores.mjs).`)

const conReclutador = new Set((await leer(cp.from("reclutadores").select("id"), "los reclutadores de cp")).map(r => r.id))
const filas = candidatos.map(c => {
  const reclutadorId = reclutadorDe(c.reclutador)
  return {
    id: c.id, nombre: c.nombre.trim(), telefono: texto(c.telefono), email: texto(c.email), fuente: texto(c.source),
    departamento: texto(c.area), area: texto(c.seccion), puesto: c.puesto.trim(), etapa: etapa(c.status),
    reclutador_id: reclutadorId && conReclutador.has(reclutadorId) ? reclutadorId : null,
    fecha_aplicacion: fechaMx(c.fecha_aplicacion), fecha_cita: fechaMx(c.fecha_cita), fecha_contratacion: fechaMx(c.fecha_contratacion),
    numero_empleado: texto(c.employee_num), creado_por: null,
  }
})
for (let i = 0; i < filas.length; i += 500) {
  const { error } = await cp.from("candidatos").upsert(filas.slice(i, i + 500), { onConflict: "id" })
  if (error) throw new Error(`No se copiaron los candidatos: ${error.message}`)
}
console.log(`Candidatos copiados: ${filas.length}. Listo.`)
