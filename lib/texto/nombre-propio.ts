/**
 * Nombres, puestos, departamentos, áreas y cursos se guardan en MAYÚSCULAS; en pantalla se muestran
 * con mayúscula en cada palabra (PDF, Excel y mensajes se quedan como están, por formatos oficiales):
 * "AUXILIAR DEL SGI B" → "Auxiliar del SGI B", "GERENCIA DE PLANTA" → "Gerencia de Planta".
 * Solo cambia cómo se ve: los datos, filtros y comparaciones siguen usando el valor guardado.
 */

/** Siglas que se quedan en mayúsculas. */
const SIGLAS = new Set([
  "SGI", "EHS", "STPS", "RPS", "NOM", "IT", "TI", "RH", "PPAP", "PEPS", "FMEA", "AMEF", "APQP", "NFD", "VDA",
  "ISO", "IATF", "MSA", "SPC", "CNC", "PLC", "IMSS", "RFC", "CURP", "NSS", "KPI", "OEE", "EPP", "SAP", "ERP",
  "CEO", "QA", "QC", "MP", "PT", "LPA", "PCP", "MRO", "HSE", "SSO", "UV", "PVC", "CTPAT", "OEA", "DC3",
])

/** Uniones que van en minúscula salvo al inicio. */
const UNIONES = new Set(["de", "del", "la", "las", "los", "el", "y", "e", "o", "u", "en", "para", "por", "con", "al", "sin"])

/**
 * Letras sueltas que son uniones; las demás son niveles o iniciales (A, B, C…). La "a" en medio del
 * texto es preposición ("Inducción a la Empresa"); al final es nivel ("Auxiliar de Almacén A").
 */
const LETRAS_UNION = new Set(["y", "e", "o", "u"])

/** Ordinales abreviados ("1ER", "2DO") y números romanos. */
const ORDINAL = /^\d+(er|ro|do|to|vo|no|mo)$/i
const ROMANO = /^(i{1,3}|iv|v|vi{1,3}|ix|x)$/i

function palabra(token: string, inicio: boolean, final: boolean): string {
  if (!/[a-záéíóúüñ]/i.test(token)) return token
  const mayus = token.toLocaleUpperCase("es-MX")
  const minus = token.toLocaleLowerCase("es-MX")
  if (SIGLAS.has(mayus.replace(/\.$/, ""))) return mayus
  if (ORDINAL.test(token)) return minus
  if (ROMANO.test(token) && !inicio && token.length > 1) return mayus
  if (token.length === 1) return !inicio && (LETRAS_UNION.has(minus) || (minus === "a" && !final)) ? minus : mayus
  if (!inicio && UNIONES.has(minus)) return minus
  return minus.charAt(0).toLocaleUpperCase("es-MX") + minus.slice(1)
}

/** Texto en mayúscula por palabra, con siglas, niveles y uniones en su forma correcta. */
export function nombrePropio(texto: string): string
export function nombrePropio(texto: string | null | undefined): string | null | undefined
export function nombrePropio(texto: string | null | undefined): string | null | undefined {
  if (!texto) return texto
  // Partes con su separador; se marca cuál es la última palabra para distinguir la "a" final.
  const partes = texto.split(/(\s+)/).flatMap(bloque => {
    if (!bloque || /^\s+$/.test(bloque)) return [{ texto: bloque, palabra: false, codigo: false }]
    // Un bloque con dígitos es un código (RG-REC-048, GP12, 5S): tal cual, en mayúsculas.
    if (/\d/.test(bloque) && !ORDINAL.test(bloque)) return [{ texto: bloque, palabra: true, codigo: true }]
    // Dentro del bloque, cada parte entre guiones, diagonales, paréntesis o puntos.
    return bloque.split(/([\-/()·.,]+)/).map(parte => ({
      texto: parte, palabra: Boolean(parte) && !/^[\-/()·.,]+$/.test(parte), codigo: false,
    }))
  })
  const ultima = partes.findLastIndex(parte => parte.palabra)
  let inicio = true
  return partes.map((parte, index) => {
    if (!parte.palabra) return parte.texto
    const resultado = parte.codigo ? parte.texto.toLocaleUpperCase("es-MX") : palabra(parte.texto, inicio, index === ultima)
    inicio = false
    return resultado
  }).join("")
}
