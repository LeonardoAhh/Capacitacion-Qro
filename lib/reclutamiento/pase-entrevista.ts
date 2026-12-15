/**
 * Pase de entrevista del candidato como imagen PNG (1560 px de ancho): un boleto horizontal con
 * talón, dibujado en canvas. Es un documento para compartir: colores y tamaños fijos (papel blanco, tinta negra), fuera
 * de los tokens de pantalla, igual que los formatos impresos. Solo en el navegador.
 */
import { COMPANY_CITY, COMPANY_NAME, COMPANY_PARK, COMPANY_STREET } from "@/lib/constants/company"
import { nombrePropio } from "@/lib/texto/nombre-propio"

export interface DatosPase {
  candidato: string
  puesto: string
  /** Quién lo recibe, como aparece en el pase ("Lic. Ana López"). */
  reclutador: string
  /** Fecha corta, en el cajetín y en el talón ("Mié 9 Dic 26"). */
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
  talon: "Entrevista",
} as const

const ESCALA = 3
// Boleto horizontal: cuerpo a la izquierda y talón a la derecha, separados por la perforación.
const ANCHO = 520
const TALON = 96
const ALTO_MINIMO = 224
// Medidas del documento en px del boleto (antes de escalar). Navy de la marca (#0B2C6B) solo en el talón.
const T = {
  papel: "#ffffff", tinta: "#000000", tenue: "#403d3a", linea: "#d9d9d9",
  talon: "#0b2c6b", talonTexto: "#ffffff", talonTenue: "rgba(255, 255, 255, 0.72)", perforacion: "rgba(255, 255, 255, 0.4)",
  borde: 1, radioTarjeta: 12, muesca: 8,
  xs: 4, sm: 8, md: 12, lg: 16, margen: 16,
  titulo: 24, tituloLinea: 1.2, tituloTracking: "-0.3px",
  texto: 14, textoLinea: 1.5, pie: 12, fechaTalon: 18,
  // Etiquetas de plano: mayúsculas con 0.05em, como el cajetín de la app.
  etiqueta: 11, etiquetaLinea: 1.5, etiquetaTracking: "0.55px",
  fuerte: 600, normal: 400,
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

function etiqueta(ctx: CanvasRenderingContext2D, texto: string, x: number, y: number, color: string = T.tenue): number {
  ctx.fillStyle = color
  fuente(ctx, T.fuerte, T.etiqueta, T.etiquetaTracking)
  ctx.fillText(texto.toLocaleUpperCase("es-MX"), x, y)
  return y + T.etiqueta * T.etiquetaLinea
}

function linea(ctx: CanvasRenderingContext2D, x1: number, y1: number, x2: number, y2: number) {
  ctx.strokeStyle = T.linea
  ctx.lineWidth = T.borde
  ctx.beginPath()
  ctx.moveTo(x1, y1)
  ctx.lineTo(x2, y2)
  ctx.stroke()
}

const textoAncho = ANCHO - TALON - T.margen * 2

/** Dibuja el cuerpo del boleto y devuelve dónde termina. */
function cuerpo(ctx: CanvasRenderingContext2D, datos: DatosPase): number {
  const x = T.margen
  // Encabezado: empresa y título como etiqueta de plano; luego el candidato y su puesto.
  let y = etiqueta(ctx, `${PASE.empresa} · ${PASE.titulo}`, x, T.lg) + T.xs
  y = escribir(ctx, ajustar(ctx, nombrePropio(datos.candidato), textoAncho, 3, T.titulo, T.texto, T.fuerte, T.tituloLinea, T.tituloTracking), x, y, T.tinta, T.fuerte, T.tituloTracking)
  y = escribir(ctx, ajustar(ctx, nombrePropio(datos.puesto), textoAncho, 2, T.texto, T.texto, T.normal, T.textoLinea), x, y + T.xs, T.tenue, T.normal)

  // Cajetín: fecha y con quién acude, luego la ubicación; solo líneas interiores.
  const arriba = y + T.md
  linea(ctx, x, arriba, x + textoAncho, arriba)
  const columna = textoAncho / 2
  const fecha = datos.fecha ? ajustar(ctx, datos.fecha, columna - T.md, 3, T.texto, T.texto, T.fuerte, T.textoLinea) : null
  const reclutador = ajustar(ctx, nombrePropio(datos.reclutador), fecha ? columna - T.md : textoAncho, 3, T.texto, T.texto, T.fuerte, T.textoLinea)
  const valorY = arriba + T.sm + T.etiqueta * T.etiquetaLinea + T.xs
  if (fecha) {
    etiqueta(ctx, PASE.fecha, x, arriba + T.sm)
    escribir(ctx, fecha, x, valorY, T.tinta, T.fuerte)
  }
  const reclutadorX = fecha ? x + columna + T.md : x
  etiqueta(ctx, PASE.reclutador, reclutadorX, arriba + T.sm)
  escribir(ctx, reclutador, reclutadorX, valorY, T.tinta, T.fuerte)
  y = valorY + Math.max(fecha ? fecha.lineas.length * fecha.alto : 0, reclutador.lineas.length * reclutador.alto) + T.sm
  if (fecha) linea(ctx, x + columna, arriba, x + columna, y)
  linea(ctx, x, y, x + textoAncho, y)

  y = etiqueta(ctx, PASE.ubicacion, x, y + T.sm) + T.xs
  y = escribir(ctx, ajustar(ctx, PASE.lugar, textoAncho, 3, T.texto, T.texto, T.fuerte, T.textoLinea), x, y, T.tinta, T.fuerte)
  y = escribir(ctx, ajustar(ctx, PASE.domicilio, textoAncho, 3, T.texto, T.texto, T.normal, T.textoLinea), x, y, T.tenue, T.normal) + T.sm
  linea(ctx, x, y, x + textoAncho, y)

  // Pie: lo que se presenta en la caseta.
  y = escribir(ctx, ajustar(ctx, PASE.identificacion, textoAncho, 3, T.pie, T.pie, T.fuerte, T.textoLinea), x, y + T.md, T.tinta, T.fuerte)
  return escribir(ctx, ajustar(ctx, PASE.acceso, textoAncho, 3, T.pie, T.pie, T.normal, T.textoLinea), x, y + T.xs, T.tenue, T.normal)
}

/** Largo del texto girado del talón, para que el boleto nunca sea más bajo que él. */
function largoTalon(ctx: CanvasRenderingContext2D, datos: DatosPase): number {
  fuente(ctx, T.fuerte, T.etiqueta, T.etiquetaTracking)
  const rotulo = ctx.measureText(PASE.talon).width
  if (!datos.fecha) return rotulo
  fuente(ctx, T.fuerte, T.fechaTalon)
  return Math.max(rotulo, ctx.measureText(datos.fecha).width)
}

/** Talón navy con la perforación y la fecha corta girada, que es lo que busca la caseta. */
function talon(ctx: CanvasRenderingContext2D, datos: DatosPase, alto: number) {
  const x = ANCHO - TALON
  ctx.fillStyle = T.talon
  ctx.fillRect(x, 0, TALON, alto)
  ctx.strokeStyle = T.perforacion
  ctx.lineWidth = T.borde
  ctx.setLineDash([4, 4])
  ctx.beginPath()
  ctx.moveTo(x + T.borde / 2, T.muesca + T.xs)
  ctx.lineTo(x + T.borde / 2, alto - T.muesca - T.xs)
  ctx.stroke()
  ctx.setLineDash([])

  ctx.save()
  ctx.translate(x + TALON / 2, alto / 2)
  ctx.rotate(-Math.PI / 2)
  ctx.textAlign = "center"
  ctx.textBaseline = "middle"
  const separacion = datos.fecha ? T.md : 0
  etiqueta(ctx, PASE.talon, 0, -separacion, T.talonTenue)
  if (datos.fecha) {
    ctx.fillStyle = T.talonTexto
    fuente(ctx, T.fuerte, T.fechaTalon)
    ctx.fillText(datos.fecha, 0, separacion)
  }
  ctx.restore()
}

function contexto(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
  const ctx = canvas.getContext("2d")
  if (!ctx) throw new Error("No se pudo generar el pase")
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
  const alto = Math.ceil(Math.max(ALTO_MINIMO, fin + T.lg, largoTalon(ctx, datos) + (T.muesca + T.lg) * 2))

  canvas.height = alto * ESCALA
  ctx = contexto(canvas)
  ctx.save()
  rectRedondo(ctx, 0, 0, ANCHO, alto, T.radioTarjeta)
  ctx.clip()
  ctx.fillStyle = T.papel
  ctx.fillRect(0, 0, ANCHO, alto)
  cuerpo(ctx, datos)
  talon(ctx, datos, alto)
  ctx.restore()
  ctx.strokeStyle = T.linea
  ctx.lineWidth = T.borde
  rectRedondo(ctx, T.borde / 2, T.borde / 2, ANCHO - T.borde, alto - T.borde, T.radioTarjeta)
  ctx.stroke()

  // Muescas de la perforación: se recortan del boleto (transparentes) y llevan el mismo borde.
  const muescaX = ANCHO - TALON
  ctx.globalCompositeOperation = "destination-out"
  for (const y of [0, alto]) {
    ctx.beginPath()
    ctx.arc(muescaX, y, T.muesca, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.globalCompositeOperation = "source-over"
  ctx.beginPath()
  ctx.arc(muescaX, 0, T.muesca, 0, Math.PI)
  ctx.stroke()
  ctx.beginPath()
  ctx.arc(muescaX, alto, T.muesca, Math.PI, Math.PI * 2)
  ctx.stroke()

  return new Promise((resolve, reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error("No fue posible convertir el pase a imagen.")), "image/png"))
}

/** Como en rys: si el reclutador no tiene nombre de pase, "Lic." con su primer nombre y apellido. */
export function nombreEnPase(nombrePase: string | null, nombre: string): string {
  if (nombrePase?.trim()) return nombrePase.trim()
  const partes = nombre.trim().split(/\s+/)
  return `Lic. ${partes[0]}${partes.length > 1 ? ` ${partes[partes.length - 1]}` : ""}`
}
