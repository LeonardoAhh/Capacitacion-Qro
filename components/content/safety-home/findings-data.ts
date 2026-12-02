import { supabase } from "@/lib/supabase/client"
import { isoATexto, textoAISO } from "@/lib/fechas"
import type { FindingPreview } from "./finding-constraints"
import {
  FINDING_DEADLINES,
  isoWeek,
  MAX_FINDING_DESCRIPTION_LENGTH,
  MAX_FINDING_IMAGES,
  MAX_FINDING_TITLE_LENGTH,
  type FindingDeadline,
  type FindingStatus,
} from "./finding-constraints"
import { isCompletionEvidenceFile, isFindingImageFile } from "./finding-file-types"

const BUCKET = "safety-findings"

type FindingRow = {
  id: string
  title: string
  description: string
  departments: string[]
  responsibles: string[]
  status: FindingStatus
  deadline: FindingDeadline | null
  finding_date: string
  evidence_paths: string[]
  completion_evidence_paths: string[]
}

function toIsoDate(value: string): string {
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value
  return textoAISO(value) ?? value
}

/** Lo necesario para contar hallazgos (indicadores): sin imágenes ni URLs firmadas. */
export type FindingSummary = Pick<FindingPreview, "areas" | "status" | "deadline" | "date">

export async function loadFindingSummaries(): Promise<FindingSummary[]> {
  const { data, error } = await supabase.from("safety_findings").select("departments,status,deadline,finding_date")
  if (error) throw error
  return (data ?? []).map(row => ({
    areas: row.departments as string[],
    status: row.status as FindingPreview["status"],
    deadline: row.deadline as FindingPreview["deadline"],
    date: isoATexto(row.finding_date as string),
  }))
}

/** Lote máximo por petición de firmado (la API acepta listas; se parte para no mandar cuerpos enormes). */
const LOTE_FIRMAS = 200

/**
 * Firma muchas rutas con pocas peticiones. Una ruta que no se pudo firmar queda fuera del mapa
 * (la foto se omite, como antes con la firma individual).
 */
async function firmarRutas(rutas: string[]): Promise<Map<string, string>> {
  const unicas = [...new Set(rutas)]
  const firmadas = new Map<string, string>()
  for (let inicio = 0; inicio < unicas.length; inicio += LOTE_FIRMAS) {
    const lote = unicas.slice(inicio, inicio + LOTE_FIRMAS)
    const { data, error } = await supabase.storage.from(BUCKET).createSignedUrls(lote, 3600)
    if (error) {
      console.warn("No se pudieron firmar evidencias de Safe Walk:", error)
      continue
    }
    for (const item of data ?? []) {
      if (item.path && item.signedUrl && !item.error) firmadas.set(item.path, item.signedUrl)
      else if (item.error) console.warn("No se pudo firmar evidencia de Safe Walk:", item.path, item.error)
    }
  }
  return firmadas
}

/** Hallazgos con sus fotos firmadas; con `rango` (AAAA-MM-DD), solo los de esas fechas (reporte semanal). */
export async function loadFindings(rango?: { desde: string; hasta: string }): Promise<FindingPreview[]> {
  let query = supabase.from("safety_findings")
    .select("id,title,description,departments,responsibles,status,deadline,finding_date,evidence_paths,completion_evidence_paths")
  if (rango) query = query.gte("finding_date", rango.desde).lte("finding_date", rango.hasta)
  const { data, error } = await query
    .order("finding_date", { ascending: false })
    .order("created_at", { ascending: false })
  if (error) throw error

  const rows = (data ?? []) as FindingRow[]
  // Una sola petición firma todas las fotos (antes era una por foto).
  const firmadas = await firmarRutas(rows.flatMap(row => [...row.evidence_paths, ...row.completion_evidence_paths]))
  const signPath = (path: string) => firmadas.get(path) ?? ""

  return rows.map((row) => {
    const rawUrls = row.evidence_paths.map(signPath)
    const completionUrls = row.completion_evidence_paths.map(signPath)
    const urls = rawUrls.filter(Boolean)
    const [year] = row.finding_date.split("-")
    return {
      id: row.id,
      week: isoWeek(row.finding_date),
      year: Number(year),
      title: row.title,
      description: row.description,
      areas: row.departments,
      responsibles: row.responsibles,
      date: isoATexto(row.finding_date),
      status: row.status,
      deadline: row.deadline,
      src: urls[0] ?? "",
      evidences: urls,
      alt: row.title,
      evidencePaths: row.evidence_paths,
      completionEvidencePaths: row.completion_evidence_paths,
      completionEvidences: completionUrls,
    }
  })
}

export async function updateFinding(finding: FindingPreview): Promise<void> {
  if (finding.title.trim().length > MAX_FINDING_TITLE_LENGTH) throw new Error("Título demasiado largo")
  if (finding.description.length > MAX_FINDING_DESCRIPTION_LENGTH) throw new Error("Descripción demasiado larga")
  if (finding.deadline && !FINDING_DEADLINES.includes(finding.deadline)) throw new Error("Plazo no válido")
  if (!finding.areas.length || !finding.responsibles.length) throw new Error("Falta departamento o responsable")
  const { data, error } = await supabase.from("safety_findings").update({
    title: finding.title,
    description: finding.description,
    departments: finding.areas,
    responsibles: finding.responsibles,
    status: finding.status,
    deadline: finding.deadline,
    finding_date: toIsoDate(finding.date),
  }).eq("id", finding.id).select("id").single()
  if (error || !data) throw error ?? new Error("No se pudo actualizar el hallazgo")
}

/**
 * Cierra o reabre un hallazgo sin pasar por Editar. Cerrar exige evidencia de cumplimiento;
 * reabrir lo regresa a "En seguimiento" (ya tuvo atención, no vuelve a cero).
 */
export async function setFindingStatus(finding: FindingPreview, status: FindingStatus): Promise<void> {
  if (status === "Cerrado" && finding.completionEvidencePaths.length === 0) {
    throw new Error("Adjunta la evidencia de cumplimiento antes de cerrar el hallazgo.")
  }
  const { data, error } = await supabase.from("safety_findings")
    .update({ status }).eq("id", finding.id).select("id").single()
  if (error || !data) throw error ?? new Error("No se pudo cambiar el estado del hallazgo")
}

export async function addCompletionEvidence(finding: FindingPreview, files: File[]): Promise<void> {
  if (!files.length || files.length > MAX_FINDING_IMAGES) throw new Error("Cantidad de imágenes no válida")
  if (!files.every(isCompletionEvidenceFile)) throw new Error("Solo se permiten imágenes o PDF")
  const { data: userData, error: userError } = await supabase.auth.getUser()
  if (userError || !userData.user) throw userError ?? new Error("Inicia sesión para agregar evidencia.")
  const paths: string[] = []
  try {
    const { data: current, error: readError } = await supabase.from("safety_findings")
      .select("completion_evidence_paths,status").eq("id", finding.id).single()
    if (readError) throw readError
    const existingPaths = current.completion_evidence_paths
    // Con la primera evidencia, un hallazgo Abierto pasa solo a En seguimiento; los demás estados no cambian.
    const status: FindingStatus = current.status === "Abierto" ? "En seguimiento" : current.status
    if (existingPaths.length + files.length > MAX_FINDING_IMAGES) throw new Error("Demasiadas evidencias de cumplimiento")
    for (const file of files) {
      const path = `${userData.user.id}/${finding.id}/completion/${crypto.randomUUID()}.${file.name.split(".").pop()?.toLowerCase()}`
      const { error } = await supabase.storage.from(BUCKET).upload(path, file, { contentType: file.type })
      if (error) throw error
      paths.push(path)
    }
    const { data, error } = await supabase.from("safety_findings")
      .update({ completion_evidence_paths: [...existingPaths, ...paths], status })
      .eq("id", finding.id).select("id").single()
    if (error || !data) throw error ?? new Error("No se pudo actualizar el hallazgo")
  } catch (error) {
    if (paths.length) await supabase.storage.from(BUCKET).remove(paths)
    throw error
  }
}

export async function deleteFinding(finding: FindingPreview): Promise<void> {
  const { data, error } = await supabase.from("safety_findings")
    .delete().eq("id", finding.id).select("id").single()
  if (error || !data) throw error ?? new Error("No se pudo borrar el hallazgo")
  const allPaths = [...finding.evidencePaths, ...finding.completionEvidencePaths]
  if (allPaths.length) {
    const { error: storageError } = await supabase.storage.from(BUCKET).remove(allPaths)
    if (storageError) console.error("No se pudieron borrar las evidencias del hallazgo.", storageError)
  }
}

/**
 * Crea el hallazgo con sus fotos: archivos nuevos (se suben) y/o rutas que ya están en el
 * bucket (fotos del recorrido, que pasan tal cual sin copiarse). Devuelve el id del hallazgo.
 */
export async function createFinding(
  input: Omit<FindingPreview, "id" | "src" | "evidences" | "evidencePaths" | "completionEvidencePaths" | "completionEvidences" | "alt" | "week" | "year">,
  files: File[],
  existingPaths: string[] = [],
): Promise<string> {
  if (input.title.trim().length > MAX_FINDING_TITLE_LENGTH) throw new Error("Título demasiado largo")
  if (input.description.length > MAX_FINDING_DESCRIPTION_LENGTH) throw new Error("Descripción demasiado larga")
  if (!input.deadline || !FINDING_DEADLINES.includes(input.deadline)) throw new Error("Plazo no válido")
  if (!input.areas.length || !input.responsibles.length) throw new Error("Falta departamento o responsable")
  const total = files.length + existingPaths.length
  if (total < 1 || total > MAX_FINDING_IMAGES) throw new Error("Cantidad de imágenes no válida")
  if (!files.every(isFindingImageFile)) throw new Error("Solo se permiten imágenes del hallazgo")
  const { data: userData, error: userError } = await supabase.auth.getUser()
  if (userError || !userData.user) throw userError ?? new Error("Inicia sesión para crear hallazgos.")
  const findingId = crypto.randomUUID()
  const paths: string[] = []
  try {
    for (const file of files) {
      const path = `${userData.user.id}/${findingId}/${crypto.randomUUID()}.${file.name.split(".").pop()?.toLowerCase()}`
      const { error } = await supabase.storage.from(BUCKET).upload(path, file, { contentType: file.type })
      if (error) throw error
      paths.push(path)
    }
    const { error } = await supabase.from("safety_findings").insert({
      id: findingId,
      title: input.title,
      description: input.description,
      departments: input.areas,
      responsibles: input.responsibles,
      status: input.status,
      deadline: input.deadline,
      finding_date: toIsoDate(input.date),
      evidence_paths: [...existingPaths, ...paths],
      created_by: userData.user.id,
    })
    if (error) throw error
    return findingId
  } catch (error) {
    if (paths.length) await supabase.storage.from(BUCKET).remove(paths)
    throw error
  }
}
