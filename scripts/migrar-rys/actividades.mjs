/**
 * Copia de rys a cp las tareas abiertas de /activities → kanban_tarjetas del tablero de
 * Reclutamiento (Reclutamiento › Actividades), con el mismo id (se puede volver a correr sin
 * duplicar). No se copian las completadas, ni evidencias ni imagen de referencia.
 *   tipo:        rutinaria → Responsabilidad; vacante → Vacante; única y soporte → Actividad.
 *   estado:      pendiente → Por hacer; en proceso → En progreso.
 *   responsable: la persona de cp con el mismo correo que en rys; sin coincidencia, sin asignar.
 * Los avisos de "te asignó" que la base genera al copiar se borran: no son asignaciones nuevas.
 * Corre primero supabase/migrations/202612101100_kanban_reclutamiento.sql en cp.
 *
 * Lee la URL de rys de rys/.env y la de cp y su llave de servicio de cp/.env.local. Falta solo
 * la llave de servicio de rys:  $env:RYS_SUPABASE_SERVICE_ROLE_KEY = "..."
 *
 * Uso:
 *   node scripts/migrar-rys/actividades.mjs --dry-run
 *   node scripts/migrar-rys/actividades.mjs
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
const correo = (texto) => String(texto ?? "").trim().toLowerCase()

/** Correos de los usuarios de rys (están en Auth, no en profiles). */
async function correosRys() {
  const porId = new Map()
  for (let pagina = 1; ; pagina++) {
    const { data, error } = await rys.auth.admin.listUsers({ page: pagina, perPage: 1000 })
    if (error) throw new Error(`No se pudieron leer los usuarios de rys: ${error.message}`)
    for (const u of data.users) if (u.email) porId.set(u.id, correo(u.email))
    if (data.users.length < 1000) return porId
  }
}

const TIPO = { rutinaria: "responsabilidad", vacante: "vacante", unica: "actividad", soporte: "actividad" }
const ESTADO = { pendiente: "por_hacer", en_proceso: "en_progreso" }

const [actividades, correoDe, perfilesCp] = await Promise.all([
  leer(rys.from("activities").select("id, titulo, descripcion, asignado_a, estado, tipo").neq("estado", "completada"), "las actividades de rys"),
  correosRys(),
  leer(cp.from("profiles").select("user_id, email, role"), "las cuentas de cp"),
])
const usuarioCp = new Map(perfilesCp.filter(p => p.email && ["dev", "admin", "analista"].includes(p.role)).map(p => [correo(p.email), p.user_id]))

const sinResponsable = new Set()
const filas = actividades.map(a => {
  const tipo = TIPO[a.tipo] ?? "actividad"
  const email = a.asignado_a ? correoDe.get(a.asignado_a) : null
  const responsable = email ? usuarioCp.get(email) ?? null : null
  if (a.asignado_a && !responsable) sinResponsable.add(email ?? a.asignado_a)
  return {
    id: a.id, tablero: "reclutamiento", tipo,
    estado: tipo === "responsabilidad" ? "por_hacer" : ESTADO[a.estado] ?? "por_hacer",
    prioridad: "media",
    titulo: String(a.titulo ?? "").trim().slice(0, 120) || "SIN TÍTULO",
    descripcion: String(a.descripcion ?? "").trim().slice(0, 1000),
    responsable_id: responsable, repeticion: "ninguna", colaboradores: [],
  }
})

const cuenta = (tipo) => filas.filter(f => f.tipo === tipo).length
console.log(`Tareas abiertas en rys: ${filas.length} (actividades ${cuenta("actividad")}, responsabilidades ${cuenta("responsabilidad")}, vacantes ${cuenta("vacante")}).`)
if (sinResponsable.size) console.log(`Sin cuenta de Reclutamiento en cp con ese correo (quedan sin asignar): ${[...sinResponsable].join(", ")}`)
if (DRY_RUN) process.exit(0)

const ya = new Set((await leer(cp.from("kanban_tarjetas").select("id").in("id", filas.map(f => f.id)), "las tarjetas de cp")).map(t => t.id))
const nuevas = filas.filter(f => !ya.has(f.id))
for (let i = 0; i < nuevas.length; i += 200) {
  const lote = nuevas.slice(i, i + 200)
  const { error } = await cp.from("kanban_tarjetas").insert(lote)
  if (error) throw new Error(`No se copiaron las tareas: ${error.message}`)
  const { error: errorAvisos } = await cp.from("kanban_avisos").delete().in("tarjeta_id", lote.map(f => f.id))
  if (errorAvisos) console.log(`Aviso: no se pudieron quitar los avisos de asignación (${errorAvisos.message}).`)
}
console.log(`Tareas copiadas: ${nuevas.length} (ya estaban: ${filas.length - nuevas.length}). Listo.`)
