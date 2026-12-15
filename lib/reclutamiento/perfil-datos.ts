import { supabase } from "@/lib/supabase/client"
import { describeSupabaseError } from "@/lib/supabase/errors"
import type {
  AlcanceProceso,
  BloqueProceso,
  EtapaCorte,
  IluoCorte,
  IluoEvaluacion,
  IluoLineaRoja,
  IluoPregunta,
  IluoProceso,
  IluoPrueba,
  IluoReglaOperativa,
  IluoRespuesta,
  NivelIluo,
  UsuarioPerfil,
} from "@/lib/reclutamiento/perfil"

export interface DatosPerfilPagina {
  usuarios: UsuarioPerfil[]
  procesos: IluoProceso[]
  lineasRojas: IluoLineaRoja[]
  pruebas: IluoPrueba[]
  reglasOperativas: IluoReglaOperativa[]
  evaluaciones: IluoEvaluacion[]
  cortes: IluoCorte[]
  preguntas: IluoPregunta[]
  respuestas: IluoRespuesta[]
}

let accesoPerfilCache: { userId: string; valor: Promise<boolean> } | null = null

export function consultarAccesoPerfil(userId: string): Promise<boolean> {
  if (accesoPerfilCache?.userId === userId) return accesoPerfilCache.valor
  const promesa = Promise.resolve(supabase.rpc("tiene_perfil_reclutamiento"))
    .then(({ data, error }) => {
      if (error) {
        accesoPerfilCache = null
        return false
      }
      return Boolean(data)
    })
    .catch(() => {
      accesoPerfilCache = null
      return false
    })
  accesoPerfilCache = { userId, valor: promesa }
  return promesa
}

export async function cargarDatosPerfil(): Promise<DatosPerfilPagina> {
  const [
    usuariosRes,
    procesosRes,
    lineasRes,
    pruebasRes,
    reglasRes,
    evalRes,
    cortesRes,
    preguntasRes,
    respuestasRes,
  ] = await Promise.all([
    supabase.rpc("listar_perfiles_reclutamiento"),
    supabase
      .from("iluo_procesos")
      .select("id, clave, bloque, orden, nombre, descripcion, alcance, meta_30, meta_60, meta_90, requiere_autorizacion_siempre, activo")
      .order("orden", { ascending: true })
      .order("nombre", { ascending: true }),
    supabase
      .from("iluo_lineas_rojas")
      .select("id, clave, orden, titulo, detalle, activo")
      .order("orden", { ascending: true })
      .order("titulo", { ascending: true }),
    supabase
      .from("iluo_pruebas")
      .select("id, clave, orden, nombre, codigo, enfoque, aplica_operativos, aplica_administrativos, activo")
      .order("orden", { ascending: true })
      .order("nombre", { ascending: true }),
    supabase
      .from("iluo_reglas_operativas")
      .select("id, clave, orden, titulo, valor, activo")
      .order("orden", { ascending: true })
      .order("titulo", { ascending: true }),
    supabase
      .from("iluo_evaluaciones")
      .select("user_id, proceso_id, nivel, comentario, evaluado_en, evaluado_por, solicitud_revision, solicitud_nota, solicitud_en"),
    supabase
      .from("iluo_cortes")
      .select("user_id, etapa, completado, fecha_revision, porcentaje_avance, acuerdos, actualizado_en"),
    supabase
      .from("iluo_preguntas")
      .select("id, clave, bloque, etapa, orden, pregunta, opciones, respuesta_correcta, explicacion, activo")
      .order("etapa", { ascending: true })
      .order("orden", { ascending: true })
      .order("pregunta", { ascending: true }),
    supabase
      .from("iluo_respuestas")
      .select("user_id, pregunta_id, opcion_elegida, es_correcta, respondida_en"),
  ])

  const err =
    usuariosRes.error ??
    procesosRes.error ??
    lineasRes.error ??
    pruebasRes.error ??
    reglasRes.error ??
    evalRes.error ??
    cortesRes.error ??
    preguntasRes.error ??
    respuestasRes.error
  if (err) throw new Error(describeSupabaseError(err, "No se pudo cargar el módulo de Perfil"))

  return {
    usuarios: (usuariosRes.data ?? []) as UsuarioPerfil[],
    procesos: (procesosRes.data ?? []) as IluoProceso[],
    lineasRojas: (lineasRes.data ?? []) as IluoLineaRoja[],
    pruebas: (pruebasRes.data ?? []) as IluoPrueba[],
    reglasOperativas: (reglasRes.data ?? []) as IluoReglaOperativa[],
    evaluaciones: (evalRes.data ?? []) as IluoEvaluacion[],
    cortes: (cortesRes.data ?? []) as IluoCorte[],
    preguntas: (preguntasRes.data ?? []) as IluoPregunta[],
    respuestas: (respuestasRes.data ?? []) as IluoRespuesta[],
  }
}

export async function guardarEvaluacionIluo(datos: {
  user_id: string
  proceso_id: string
  nivel: NivelIluo | null
  comentario: string | null
  evaluado_por: string | null
}): Promise<void> {
  const ahora = new Date().toISOString()
  const { error } = await supabase
    .from("iluo_evaluaciones")
    .upsert(
      {
        user_id: datos.user_id,
        proceso_id: datos.proceso_id,
        nivel: datos.nivel,
        comentario: datos.comentario?.trim() || null,
        evaluado_en: datos.nivel ? ahora : null,
        evaluado_por: datos.nivel ? datos.evaluado_por : null,
        solicitud_revision: false,
        solicitud_nota: null,
        solicitud_en: null,
      },
      { onConflict: "user_id,proceso_id" },
    )
  if (error) throw new Error(describeSupabaseError(error, "No se pudo guardar la evaluación"))
}

export async function solicitarRevisionIluo(datos: {
  user_id: string
  proceso_id: string
  activar: boolean
  nota?: string | null
}): Promise<void> {
  const { error } = await supabase.rpc("solicitar_revision_iluo", {
    p_user_id: datos.user_id,
    p_proceso_id: datos.proceso_id,
    p_activar: datos.activar,
    p_nota: datos.nota?.trim() || null,
  })
  if (error) throw new Error(describeSupabaseError(error, "No se pudo actualizar la solicitud de revisión"))
}

export async function responderPreguntaIluo(datos: {
  user_id: string
  pregunta_id: string
  opcion: number
}): Promise<boolean> {
  const { data, error } = await supabase.rpc("responder_pregunta_iluo", {
    p_user_id: datos.user_id,
    p_pregunta_id: datos.pregunta_id,
    p_opcion: datos.opcion,
  })
  if (error) throw new Error(describeSupabaseError(error, "No se pudo registrar la respuesta"))
  return Boolean(data)
}

export async function limpiarRespuestasIluo(userId: string, preguntaIds: string[]): Promise<void> {
  if (preguntaIds.length === 0) return
  const { error } = await supabase
    .from("iluo_respuestas")
    .delete()
    .eq("user_id", userId)
    .in("pregunta_id", preguntaIds)
  if (error) throw new Error(describeSupabaseError(error, "No se pudieron reiniciar las respuestas"))
}

export async function guardarCorteIluo(datos: {
  user_id: string
  etapa: EtapaCorte
  completado: boolean
  fecha_revision: string | null
  porcentaje_avance: number | null
  acuerdos: string | null
  revisado_por: string | null
}): Promise<void> {
  const { error } = await supabase
    .from("iluo_cortes")
    .upsert(
      {
        user_id: datos.user_id,
        etapa: datos.etapa,
        completado: datos.completado,
        fecha_revision: datos.fecha_revision || null,
        porcentaje_avance: datos.porcentaje_avance,
        acuerdos: datos.acuerdos?.trim() || null,
        revisado_por: datos.revisado_por,
      },
      { onConflict: "user_id,etapa" },
    )
  if (error) throw new Error(describeSupabaseError(error, "No se pudo guardar la revisión de etapa"))
}

export interface DatosProcesoIluo {
  bloque: BloqueProceso
  orden: number
  nombre: string
  descripcion: string | null
  alcance: AlcanceProceso
  meta_30: NivelIluo
  meta_60: NivelIluo
  meta_90: NivelIluo
  requiere_autorizacion_siempre: boolean
  activo: boolean
}

export async function guardarProcesoIluo(id: string | null, datos: DatosProcesoIluo): Promise<void> {
  const payload = {
    bloque: datos.bloque,
    orden: Number.isFinite(datos.orden) ? datos.orden : 0,
    nombre: datos.nombre.trim(),
    descripcion: datos.descripcion?.trim() || null,
    alcance: datos.alcance,
    meta_30: datos.meta_30,
    meta_60: datos.meta_60,
    meta_90: datos.meta_90,
    requiere_autorizacion_siempre: datos.requiere_autorizacion_siempre,
    activo: datos.activo,
  }
  if (!payload.nombre) throw new Error("Escribe el nombre del proceso")

  const { error } = id
    ? await supabase.from("iluo_procesos").update(payload).eq("id", id)
    : await supabase.from("iluo_procesos").insert(payload)
  if (error) throw new Error(describeSupabaseError(error, "No se pudo guardar el proceso"))
}

export async function eliminarProcesoIluo(id: string): Promise<void> {
  const { error } = await supabase.from("iluo_procesos").delete().eq("id", id)
  if (error) throw new Error(describeSupabaseError(error, "No se pudo eliminar el proceso"))
}

export interface DatosLineaRoja {
  orden: number
  titulo: string
  detalle: string
  activo: boolean
}

export async function guardarLineaRoja(id: string | null, datos: DatosLineaRoja): Promise<void> {
  const payload = {
    orden: Number.isFinite(datos.orden) ? datos.orden : 0,
    titulo: datos.titulo.trim(),
    detalle: datos.detalle.trim(),
    activo: datos.activo,
  }
  if (!payload.titulo) throw new Error("Escribe el título de la regla")
  if (!payload.detalle) throw new Error("Escribe el detalle de la regla")

  const { error } = id
    ? await supabase.from("iluo_lineas_rojas").update(payload).eq("id", id)
    : await supabase.from("iluo_lineas_rojas").insert(payload)
  if (error) throw new Error(describeSupabaseError(error, "No se pudo guardar la línea roja"))
}

export async function eliminarLineaRoja(id: string): Promise<void> {
  const { error } = await supabase.from("iluo_lineas_rojas").delete().eq("id", id)
  if (error) throw new Error(describeSupabaseError(error, "No se pudo eliminar la línea roja"))
}

export interface DatosPruebaIluo {
  orden: number
  nombre: string
  codigo: string
  enfoque: string
  aplica_operativos: boolean
  aplica_administrativos: boolean
  activo: boolean
}

export async function guardarPruebaIluo(id: string | null, datos: DatosPruebaIluo): Promise<void> {
  const payload = {
    orden: Number.isFinite(datos.orden) ? datos.orden : 0,
    nombre: datos.nombre.trim(),
    codigo: datos.codigo.trim(),
    enfoque: datos.enfoque.trim(),
    aplica_operativos: datos.aplica_operativos,
    aplica_administrativos: datos.aplica_administrativos,
    activo: datos.activo,
  }
  if (!payload.nombre) throw new Error("Escribe el nombre de la prueba")
  if (!payload.codigo) throw new Error("Escribe el código o formato")
  if (!payload.enfoque) throw new Error("Escribe qué evalúa la prueba")

  const { error } = id
    ? await supabase.from("iluo_pruebas").update(payload).eq("id", id)
    : await supabase.from("iluo_pruebas").insert(payload)
  if (error) throw new Error(describeSupabaseError(error, "No se pudo guardar la prueba"))
}

export async function eliminarPruebaIluo(id: string): Promise<void> {
  const { error } = await supabase.from("iluo_pruebas").delete().eq("id", id)
  if (error) throw new Error(describeSupabaseError(error, "No se pudo eliminar la prueba"))
}

export interface DatosPreguntaIluo {
  bloque: BloqueProceso
  etapa: EtapaCorte
  orden: number
  pregunta: string
  opciones: string[]
  respuesta_correcta: number
  explicacion: string | null
  activo: boolean
}

export async function guardarPreguntaIluo(id: string | null, datos: DatosPreguntaIluo): Promise<void> {
  const opcionesLimpias = datos.opciones.map(o => o.trim()).filter(Boolean)
  if (!datos.pregunta.trim()) throw new Error("Escribe la pregunta")
  if (opcionesLimpias.length < 2) throw new Error("Agrega al menos 2 opciones de respuesta")
  if (datos.respuesta_correcta < 0 || datos.respuesta_correcta >= opcionesLimpias.length) {
    throw new Error("Elige cuál opción es la correcta")
  }

  const payload = {
    bloque: datos.bloque,
    etapa: datos.etapa,
    orden: Number.isFinite(datos.orden) ? datos.orden : 0,
    pregunta: datos.pregunta.trim(),
    opciones: opcionesLimpias,
    respuesta_correcta: datos.respuesta_correcta,
    explicacion: datos.explicacion?.trim() || null,
    activo: datos.activo,
  }

  const { error } = id
    ? await supabase.from("iluo_preguntas").update(payload).eq("id", id)
    : await supabase.from("iluo_preguntas").insert(payload)
  if (error) throw new Error(describeSupabaseError(error, "No se pudo guardar la pregunta"))
}

export async function eliminarPreguntaIluo(id: string): Promise<void> {
  const { error } = await supabase.from("iluo_preguntas").delete().eq("id", id)
  if (error) throw new Error(describeSupabaseError(error, "No se pudo eliminar la pregunta"))
}
