/**
 * Pase de entrevista del candidato como imagen PNG (1080 px de ancho), dibujado en canvas como en
 * rys. Es un documento para compartir: colores y tamaños fijos (papel blanco, tinta negra), fuera
 * de los tokens de pantalla, igual que los formatos impresos. Solo en el navegador.
 */
import { COMPANY_CITY, COMPANY_NAME, COMPANY_PARK, COMPANY_STREET } from "@/lib/constants/company"
import { nombrePropio } from "@/lib/texto/nombre-propio"

export interface DatosPase {
  candidato: string
  puesto: string
  /** Quién lo recibe, como aparece en el pase ("Lic. Ana López"). */
  reclutador: string
  /** Fecha ya escrita para leer ("Miércoles 9 de diciembre"). */
  fecha: string | null
}

const PASE = {
  titulo: "Pase de entrevista",
  empresa: COMPANY_NAME.toLocaleUpperCase("es-MX"),
  candidato: "Candidato(a)",
  puesto: "Puesto",
  fecha: "Fecha",
  reclutador: "Acude con",
  ubicacion: "Ubicación",
  lugar: COMPANY_PARK,
  domicilio: `${COMPANY_STREET}, ${COMPANY_CITY}`,
  identificacion: "Presenta tu INE original en caseta de vigilancia",
  acceso: "Válido para un solo acceso · Personal e intransferible",
} as const

const ESCALA = 3
const ANCHO = 1080 / ESCALA
const ALTO_MINIMO = 1350 / ESCALA
// Medidas del documento en px de la tarjeta (antes de escalar).
const T = {
  papel: "#ffffff", tinta: "#000000", tenue: "#403d3a", suave: "#f2f2f2", linea: "#d9d9d9",
  borde: 1, radioPanel: 8, radioTarjeta: 10,
  xs: 4, sm: 8, md: 12, lg: 16, margen: 16,
  titulo: 28, tituloLinea: 1.2, tituloTracking: "-0.3px",
  texto: 14, textoLinea: 1.55, fuerte: 600, normal: 400,
} as const

interface Ajustado { lineas: string[]; tamano: number; alto: number }

const familia = () => getComputedStyle(document.body).fontFamily || "sans-serif"

function fuente(ctx: CanvasRenderingContext2D, peso: number, tamano: number, tracking = "0px") {
  ctx.font = `${peso} ${tamano}px ${familia()}`
  ;(ctx as CanvasRenderingContext2D & { letterSpacing?: string }).letterSpacing = tracking
}

function rectRedondo(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath()
  ctx.roundRect(x, y, w, h, Math.min(r, w / 2, h / 2))
}

/** Parte el texto en renglones que caben en `ancho`; las palabras más largas se cortan. */
function renglones(ctx: CanvasRenderingContext2D, texto: string, ancho: number): string[] {
  const palabras = texto.trim().split(/\s+/).filter(Boolean).flatMap(palabra => {
    if (ctx.measureText(palabra).width <= ancho) return [palabra]
    const partes: string[] = []
    let parte = ""
    for (const letra of palabra) {
      if (parte && ctx.measureText(parte + letra).width > ancho) { partes.push(parte); parte = letra } else parte += letra
    }
    return parte ? [...partes, parte] : partes
  })
  if (!palabras.length) return ["—"]
  const lineas: string[] = []
  let linea = ""
  for (const palabra of palabras) {
    const siguiente = linea ? `${linea} ${palabra}` : palabra
    if (ctx.measureText(siguiente).width <= ancho) linea = siguiente
    else { if (linea) lineas.push(linea); linea = palabra }
  }
  return linea ? [...lineas, linea] : lineas
}

/** Baja el tamaño hasta que el texto cabe en `maxLineas`. */
function ajustar(ctx: CanvasRenderingContext2D, texto: string, ancho: number, maxLineas: number, inicial: number, minimo: number, peso: number, linea: number, tracking = "0px"): Ajustado {
  for (let tamano = inicial; tamano >= minimo; tamano--) {
    fuente(ctx, peso, tamano, tracking)
    const lineas = renglones(ctx, texto, ancho)
    if (lineas.length <= maxLineas || tamano === minimo) return { lineas, tamano, alto: tamano * linea }
  }
  return { lineas: [texto], tamano: minimo, alto: minimo * linea }
}

function escribir(ctx: CanvasRenderingContext2D, texto: Ajustado, x: number, y: number, color: string, peso: number, tracking = "0px"): number {
  ctx.fillStyle = color
  fuente(ctx, peso, texto.tamano, tracking)
  texto.lineas.forEach((linea, i) => ctx.fillText(linea, x, y + i * texto.alto))
  return y + texto.lineas.length * texto.alto
}

function etiqueta(ctx: CanvasRenderingContext2D, texto: string, x: number, y: number): number {
  ctx.fillStyle = T.tenue
  fuente(ctx, T.fuerte, T.texto)
  ctx.fillText(texto, x, y)
  return y + T.texto * T.textoLinea
}

function divisor(ctx: CanvasRenderingContext2D, y: number) {
  ctx.strokeStyle = T.linea
  ctx.lineWidth = T.borde
  ctx.beginPath()
  ctx.moveTo(T.margen, y)
  ctx.lineTo(ANCHO - T.margen, y)
  ctx.stroke()
}

const textoAncho = ANCHO - T.margen * 2

function pie(ctx: CanvasRenderingContext2D) {
  const identificacion = ajustar(ctx, PASE.identificacion, textoAncho, 3, T.texto, T.texto, T.fuerte, T.textoLinea)
  const acceso = ajustar(ctx, PASE.acceso, textoAncho, 3, T.texto, T.texto, T.normal, T.textoLinea)
  return { identificacion, acceso, alto: identificacion.lineas.length * identificacion.alto + T.xs + acceso.lineas.length * acceso.alto }
}

/** Dibuja el contenido y devuelve dónde termina. */
function cuerpo(ctx: CanvasRenderingContext2D, datos: DatosPase): number {
  const x = T.margen
  // Encabezado: empresa y título.
  const empresa = ajustar(ctx, PASE.empresa, textoAncho, 1, T.texto, T.texto, T.fuerte, T.textoLinea)
  escribir(ctx, empresa, x, T.lg, T.tenue, T.fuerte)
  const tituloY = T.lg + empresa.alto + T.sm
  ctx.fillStyle = T.tinta
  fuente(ctx, T.fuerte, T.titulo, T.tituloTracking)
  ctx.fillText(PASE.titulo, x, tituloY)
  const lineaY = tituloY + T.titulo * T.tituloLinea + T.md
  divisor(ctx, lineaY)

  // Candidato y puesto.
  let y = etiqueta(ctx, PASE.candidato, x, lineaY + T.lg) + T.xs
  y = escribir(ctx, ajustar(ctx, nombrePropio(datos.candidato), textoAncho, 4, T.titulo, T.texto, T.fuerte, T.tituloLinea, T.tituloTracking), x, y, T.tinta, T.fuerte, T.tituloTracking)
  y = etiqueta(ctx, PASE.puesto, x, y + T.lg) + T.xs
  y = escribir(ctx, ajustar(ctx, nombrePropio(datos.puesto), textoAncho, 3, T.texto, T.texto, T.fuerte, T.textoLinea), x, y, T.tinta, T.fuerte)

  // Panel con fecha y con quién acude.
  y += T.lg
  const interior = textoAncho - T.md * 2
  const hueco = datos.fecha ? T.md : 0
  const ancho = datos.fecha ? (interior - hueco) / 2 : interior
  const fecha = datos.fecha ? ajustar(ctx, datos.fecha, ancho, 3, T.texto, T.texto, T.fuerte, T.textoLinea) : null
  const reclutador = ajustar(ctx, nombrePropio(datos.reclutador), ancho, 3, T.texto, T.texto, T.fuerte, T.textoLinea)
  const altoValor = Math.max(fecha ? fecha.lineas.length * fecha.alto : 0, reclutador.lineas.length * reclutador.alto)
  const altoPanel = T.md * 2 + T.texto * T.textoLinea + T.xs + altoValor
  ctx.fillStyle = T.suave
  rectRedondo(ctx, x, y, textoAncho, altoPanel, T.radioPanel)
  ctx.fill()
  const dentroX = x + T.md
  if (fecha) escribir(ctx, fecha, dentroX, etiqueta(ctx, PASE.fecha, dentroX, y + T.md) + T.xs, T.tinta, T.fuerte)
  const reclutadorX = fecha ? dentroX + ancho + hueco : dentroX
  escribir(ctx, reclutador, reclutadorX, etiqueta(ctx, PASE.reclutador, reclutadorX, y + T.md) + T.xs, T.tinta, T.fuerte)
  y += altoPanel

  // Ubicación.
  y = etiqueta(ctx, PASE.ubicacion, x, y + T.lg) + T.xs
  y = escribir(ctx, ajustar(ctx, PASE.lugar, textoAncho, 3, T.texto, T.texto, T.fuerte, T.textoLinea), x, y, T.tinta, T.fuerte)
  return escribir(ctx, ajustar(ctx, PASE.domicilio, textoAncho, 3, T.texto, T.texto, T.normal, T.textoLinea), x, y + T.xs, T.tenue, T.normal)
}

function contexto(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
  const ctx = canvas.getContext("2d")
  if (!ctx) throw new Error("No fue posible generar la imagen del pase.")
  ctx.scale(ESCALA, ESCALA)
  ctx.textBaseline = "top"
  return ctx
}

export function imagenPase(datos: DatosPase): Promise<Blob> {
  const canvas = document.createElement("canvas")
  canvas.width = ANCHO * ESCALA
  canvas.height = ALTO_MINIMO * ESCALA
  // Primera pasada solo para medir: el alto crece si el nombre o el puesto ocupan más renglones.
  let ctx = contexto(canvas)
  const fin = cuerpo(ctx, datos)
  const alto = Math.max(ALTO_MINIMO, Math.ceil(fin + T.lg + T.md + pie(ctx).alto + T.lg))

  canvas.height = alto * ESCALA
  ctx = contexto(canvas)
  ctx.save()
  rectRedondo(ctx, 0, 0, ANCHO, alto, T.radioTarjeta)
  ctx.clip()
  ctx.fillStyle = T.papel
  ctx.fillRect(0, 0, ANCHO, alto)
  cuerpo(ctx, datos)
  const { identificacion, acceso, alto: altoPie } = pie(ctx)
  const arriba = alto - T.lg - altoPie
  divisor(ctx, arriba - T.md)
  const siguiente = escribir(ctx, identificacion, T.margen, arriba, T.tinta, T.fuerte)
  escribir(ctx, acceso, T.margen, siguiente + T.xs, T.tenue, T.normal)
  ctx.restore()
  ctx.strokeStyle = T.linea
  ctx.lineWidth = T.borde
  rectRedondo(ctx, T.borde / 2, T.borde / 2, ANCHO - T.borde, alto - T.borde, T.radioTarjeta)
  ctx.stroke()

  return new Promise((resolve, reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error("No fue posible convertir el pase a imagen.")), "image/png"))
}

export function nombreArchivoPase(candidato: string): string {
  const limpio = candidato.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-zA-Z0-9]+/g, "-").replace(/^-|-$/g, "").toLowerCase()
  return `pase-entrevista-${limpio || "candidato"}.png`
}

/** Como en rys: si el reclutador no tiene nombre de pase, "Lic." con su primer nombre y apellido. */
export function nombreEnPase(nombrePase: string | null, nombre: string): string {
  if (nombrePase?.trim()) return nombrePase.trim()
  const partes = nombre.trim().split(/\s+/)
  return `Lic. ${partes[0]}${partes.length > 1 ? ` ${partes[partes.length - 1]}` : ""}`
}
