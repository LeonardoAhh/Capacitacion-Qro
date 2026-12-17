import "server-only"

import { canAccessRoute, ROLE_POLICIES, type AppRole } from "@/lib/constants/roles"
import { SAFETY_LOCKERS_PATH } from "@/lib/workspace-paths"
import { computeUniformEntitlement, MOTIVO_LABELS, SHIRT_QUOTA, SHOE_QUOTA } from "@/components/content/ehs-lockers/uniform-entitlement"
import type { UniformDeliveryRow } from "@/components/content/ehs-lockers/lockers-data"
import { motivoSinZona, ZONAS_LOCKER, zonaLocker } from "@/lib/lockers-zonas"
import { agregarAccion, fechaHoyIso, leerTodas, normalizar, type ToolContext, type ToolDefinition } from "./base"

/**
 * Lockers y Uniformes (/ehs/lockers) para el asistente: quién tiene qué locker, cuáles están libres,
 * tallas, derecho de uniforme por ciclo (30 días de ingreso o aniversario: 3 playeras y 1 calzado),
 * entregas pendientes y stock bajo. Solo lectura; las mismas reglas que la página
 * (uniform-entitlement.ts) para que ambos cuenten igual.
 */

const EJEMPLOS = 10

// Mismas etiquetas que STOCK_POOL_LABELS (lockers-data.ts usa el cliente del navegador y no se importa aquí).
const INVENTARIOS: Record<string, string> = { ingreso: "Nuevo ingreso", renovacion: "Aniversario", venta_desgaste: "Ventas / Desgaste" }

interface Empleado { id: string; numero: string | null; nombre: string; departamento: string | null; puesto: string | null; fecha_ingreso: string | null }
/** Cada zona (lib/lockers-zonas.ts) numera sus lockers: el mismo número puede estar en Calidad y en Almacén. */
interface Locker { numero: string; zona: string | null; employee_id: string | null }
const conZona = (l: Locker) => `${l.numero} (${l.zona ?? "Sin zona"})`
const ordenZona = (l: Locker) => l.zona ? ZONAS_LOCKER.indexOf(l.zona as (typeof ZONAS_LOCKER)[number]) : -1
interface Tallas { employee_id: string; talla_playera: string | null; talla_calzado: string | null; genero: string | null; locker_no_aplica: boolean; ultima_entrega: string | null }
interface Stock { inventario: string; articulo: string; tipo: string; color: string; genero: string; talla: string; cantidad: number; minimo: number }

const puedeVer = (role: AppRole) => ROLE_POLICIES[role].canManageLockers && canAccessRoute(role, SAFETY_LOCKERS_PATH)
const persona = (e: Empleado) => `${e.nombre}${e.numero ? ` (#${e.numero})` : ""}`
const texto = (valor: unknown) => (typeof valor === "string" ? valor.trim() : "")

/** Por número exacto o por nombre (todas las palabras). Máximo 5 para no llenar la respuesta. */
function buscarEmpleados(empleados: Empleado[], consulta: string): Empleado[] {
  const numero = consulta.replace(/^#/, "")
  const exacto = empleados.filter(e => e.numero === numero)
  if (exacto.length) return exacto
  const palabras = normalizar(consulta).split(/\s+/).filter(Boolean)
  return empleados.filter(e => palabras.every(p => normalizar(e.nombre).includes(p))).slice(0, 5)
}

const leerEmpleados = (ctx: ToolContext) =>
  leerTodas<Empleado>(ctx.supabase, "employees", "id, numero, nombre, departamento, puesto, fecha_ingreso")

/** Hoy a medianoche local de la planta (el servidor corre en UTC). */
function hoyLocal(): Date {
  const [y, m, d] = fechaHoyIso().split("-").map(Number)
  return new Date(y, m - 1, d)
}

const consultarLockers: ToolDefinition = {
  declaration: {
    name: "consultar_lockers",
    description:
      `Lockers del personal (Lockers y Uniformes), numerados por zona (${ZONAS_LOCKER.join(", ")}; el mismo número puede estar en varias): qué locker tiene una persona, quién tiene un número de locker en cada zona, cuántos hay asignados y libres, cuáles están libres y quién no tiene locker. Úsala cuando pregunten por lockers, casilleros o a quién asignar uno.`,
    parameters: {
      type: "OBJECT",
      properties: {
        consulta: { type: "STRING", description: "Opcional: número o nombre del empleado, o número de locker (ej. \"locker 45\")." },
      },
    },
  },
  allowed: puedeVer,
  execute: async (args, ctx) => {
    const [empleados, lockers, tallas] = await Promise.all([
      leerEmpleados(ctx),
      leerTodas<Locker>(ctx.supabase, "lockers", "numero, zona, employee_id"),
      leerTodas<Tallas>(ctx.supabase, "employee_uniform_sizes", "employee_id, talla_playera, talla_calzado, genero, locker_no_aplica, ultima_entrega"),
    ])
    agregarAccion(ctx, "Abrir Lockers y Uniformes", SAFETY_LOCKERS_PATH)

    const porId = new Map(empleados.map(e => [e.id, e]))
    const lockerDe = new Map(lockers.filter(l => l.employee_id).map(l => [l.employee_id!, l.numero]))
    const noAplica = new Set(tallas.filter(t => t.locker_no_aplica).map(t => t.employee_id))
    const libres = lockers.filter(l => !l.employee_id)
      .sort((a, b) => ordenZona(a) - ordenZona(b) || Number(a.numero) - Number(b.numero))
      .map(conZona)
    const sinLocker = empleados.filter(e => !lockerDe.has(e.id) && !noAplica.has(e.id))

    const resumen = {
      lockers_registrados: lockers.length,
      asignados: lockers.length - libres.length,
      libres: libres.length,
      lockers_libres: libres.slice(0, 30),
      personas_sin_locker: sinLocker.length,
      ejemplos_sin_locker: sinLocker.slice(0, EJEMPLOS).map(e => `${persona(e)} · ${e.departamento ?? "Sin departamento"}`),
      no_aplica: noAplica.size,
    }

    const consulta = texto(args.consulta)
    if (!consulta) return resumen

    // "locker 45" o un número que existe como locker y no como empleado: quién lo tiene en cada zona.
    const numeroLocker = consulta.match(/locker\D*(\d+)/i)?.[1] ?? (/^\d{1,3}$/.test(consulta) ? consulta : null)
    const conNumero = numeroLocker ? lockers.filter(l => Number(l.numero) === Number(numeroLocker)) : []
    if (conNumero.length && (/locker/i.test(consulta) || !empleados.some(e => e.numero === consulta))) {
      return { ...resumen, lockers: conNumero.map(locker => {
        const dueno = locker.employee_id ? porId.get(locker.employee_id) : undefined
        return { numero: locker.numero, zona: locker.zona ?? "Sin zona", estado: dueno ? "asignado" : "libre", asignado_a: dueno ? persona(dueno) : null }
      }) }
    }

    const encontrados = buscarEmpleados(empleados, consulta)
    if (!encontrados.length) return { ...resumen, aviso: `No encontré a nadie ni un locker con "${consulta}".` }
    return {
      ...resumen,
      personas: encontrados.map(e => ({
        empleado: persona(e),
        departamento: e.departamento,
        puesto: e.puesto,
        locker: lockerDe.get(e.id) ?? (noAplica.has(e.id) ? "No aplica" : "Sin locker"),
      })),
    }
  },
}

const consultarUniformes: ToolDefinition = {
  declaration: {
    name: "consultar_uniformes",
    description:
      `Uniformes del personal (Lockers y Uniformes). Cada ciclo (nuevo ingreso a los 30 días, luego cada aniversario) toca ${SHIRT_QUOTA} playeras y ${SHOE_QUOTA} calzado. Con una persona: tallas, ciclo, cuánto le falta entregar, fecha límite y sus últimas entregas. Sin persona: entregas pendientes y próximas, y el stock que está en su mínimo o agotado por inventario (Nuevo ingreso, Aniversario, Ventas / Desgaste). Úsala para tallas, entregas de uniforme, renovaciones, playeras, calzado, stock o qué comprar.`,
    parameters: {
      type: "OBJECT",
      properties: {
        consulta: { type: "STRING", description: "Opcional: número o nombre del empleado." },
        departamento: { type: "STRING", description: "Opcional: acota pendientes a un departamento." },
      },
    },
  },
  allowed: puedeVer,
  execute: async (args, ctx) => {
    const [empleados, tallas, entregas, stock] = await Promise.all([
      leerEmpleados(ctx),
      leerTodas<Tallas>(ctx.supabase, "employee_uniform_sizes", "employee_id, talla_playera, talla_calzado, genero, locker_no_aplica, ultima_entrega"),
      leerTodas<UniformDeliveryRow>(ctx.supabase, "uniform_deliveries",
        "id, employee_id, employee_numero, employee_nombre, articulo, tipo, color, genero, talla, cantidad, motivo, ciclo, firma, delivered_at"),
      leerTodas<Stock>(ctx.supabase, "uniform_stock", "inventario, articulo, tipo, color, genero, talla, cantidad, minimo"),
    ])
    agregarAccion(ctx, "Abrir Lockers y Uniformes", SAFETY_LOCKERS_PATH)

    const hoy = hoyLocal()
    const tallasDe = new Map(tallas.map(t => [t.employee_id, t]))
    const entregasDe = new Map<string, UniformDeliveryRow[]>()
    for (const entrega of entregas) {
      if (!entrega.employee_id) continue
      entregasDe.set(entrega.employee_id, [...(entregasDe.get(entrega.employee_id) ?? []), entrega])
    }
    const derecho = (e: Empleado) => computeUniformEntitlement(e.fecha_ingreso, entregasDe.get(e.id) ?? [], tallasDe.get(e.id)?.ultima_entrega ?? null, hoy)
    const fecha = (d: Date | null) => d ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}` : null

    const consulta = texto(args.consulta)
    if (consulta) {
      const encontrados = buscarEmpleados(empleados, consulta)
      if (!encontrados.length) return { aviso: `No encontré a nadie con "${consulta}".` }
      return {
        personas: encontrados.map(e => {
          const d = derecho(e)
          const t = tallasDe.get(e.id)
          return {
            empleado: persona(e),
            departamento: e.departamento,
            puesto: e.puesto,
            tallas: { playera: t?.talla_playera ?? null, calzado: t?.talla_calzado ?? null, genero: t?.genero ?? null },
            ciclo: d.cycleLabel,
            estado: { pendiente: "Entrega pendiente", proximo: "Entrega próxima", completo: "Al día", sin_fecha: "Sin fecha de ingreso" }[d.status],
            fecha_limite: fecha(d.dueDate),
            dias_para_fecha: d.daysUntilDue,
            playeras_por_entregar: d.shirtRemaining,
            calzado_por_entregar: d.shoeRemaining,
            ultima_entrega: d.lastDeliveryIso,
            ultimas_entregas: (entregasDe.get(e.id) ?? []).slice()
              .sort((a, b) => b.delivered_at.localeCompare(a.delivered_at)).slice(0, 5)
              .map(x => `${x.delivered_at.slice(0, 10)} · ${x.cantidad} ${x.articulo} ${x.talla} · ${MOTIVO_LABELS[x.motivo]}${x.firma ? " · firmada" : ""}`),
          }
        }),
      }
    }

    const depFiltro = normalizar(texto(args.departamento))
    const alcance = depFiltro ? empleados.filter(e => normalizar(e.departamento ?? "").includes(depFiltro)) : empleados
    const conDerecho = alcance.map(e => ({ e, d: derecho(e) }))
    const linea = ({ e, d }: { e: Empleado; d: ReturnType<typeof derecho> }) =>
      `${persona(e)} · ${e.departamento ?? "Sin departamento"} · ${d.cycleLabel} · faltan ${d.shirtRemaining} playeras y ${d.shoeRemaining} calzado · límite ${fecha(d.dueDate)}`
    const pendientes = conDerecho.filter(x => x.d.status === "pendiente").sort((a, b) => (a.d.daysUntilDue ?? 0) - (b.d.daysUntilDue ?? 0))
    const proximas = conDerecho.filter(x => x.d.status === "proximo").sort((a, b) => (a.d.daysUntilDue ?? 0) - (b.d.daysUntilDue ?? 0))

    const etiqueta = (s: Stock) => [s.articulo, s.tipo, s.color, s.genero !== "Unisex" ? s.genero : "", s.talla].filter(Boolean).join(" ")
    const bajo = stock.filter(s => s.cantidad <= s.minimo)
      .sort((a, b) => a.cantidad - b.cantidad)
      .map(s => `${INVENTARIOS[s.inventario] ?? s.inventario}: ${etiqueta(s)} · ${s.cantidad === 0 ? "agotado" : `quedan ${s.cantidad}`} (mínimo ${s.minimo})`)
    const existencia = Object.entries(INVENTARIOS).map(([clave, nombre]) => ({
      inventario: nombre,
      piezas: stock.filter(s => s.inventario === clave).reduce((suma, s) => suma + s.cantidad, 0),
    }))

    return {
      alcance: depFiltro ? texto(args.departamento) : "Toda la plantilla",
      entregas_pendientes: pendientes.length,
      ejemplos_pendientes: pendientes.slice(0, EJEMPLOS).map(linea),
      entregas_proximas_15_dias: proximas.length,
      ejemplos_proximas: proximas.slice(0, EJEMPLOS).map(linea),
      sin_fecha_de_ingreso: conDerecho.filter(x => x.d.status === "sin_fecha").length,
      sin_tallas: alcance.filter(e => !tallasDe.get(e.id)?.talla_playera || !tallasDe.get(e.id)?.talla_calzado).length,
      stock_por_inventario: existencia,
      stock_bajo_o_agotado: bajo.length,
      ejemplos_stock_bajo: bajo.slice(0, EJEMPLOS),
    }
  },
}

const proponerLocker: ToolDefinition = {
  declaration: {
    name: "proponer_locker",
    description:
      "Propone asignar un locker a un empleado. NO lo asigna: muestra una tarjeta y el usuario pulsa Confirmar. Cada zona numera sus lockers y solo se le da uno de su zona (Producción y Mantenimiento: Hombres o Mujeres según su corte de playera; Calidad, Almacén y Taller de moldes; los demás departamentos no usan locker). Si no dicen qué locker, toma el libre de número más bajo de su zona. Si la persona ya tenía otro, al confirmar se libera. Úsala cuando pidan \"asígnale un locker a…\" o \"dale el locker 45 a…\".",
    parameters: {
      type: "OBJECT",
      properties: {
        empleado: { type: "STRING", description: "Número o nombre del empleado." },
        locker: { type: "STRING", description: "Número de locker (1 a 999). Opcional: sin él se propone el libre más bajo." },
      },
      required: ["empleado"],
    },
  },
  allowed: puedeVer,
  execute: async (args, ctx) => {
    const consulta = texto(args.empleado)
    if (!consulta) return { error: "Falta el empleado." }
    const [empleados, lockers, tallas] = await Promise.all([
      leerEmpleados(ctx),
      leerTodas<Locker>(ctx.supabase, "lockers", "numero, zona, employee_id"),
      leerTodas<Pick<Tallas, "employee_id" | "genero">>(ctx.supabase, "employee_uniform_sizes", "employee_id, genero"),
    ])
    const encontrados = buscarEmpleados(empleados, consulta)
    if (!encontrados.length) return { error: `No encontré a "${consulta}" en Plantilla.` }
    if (encontrados.length > 1) return { error: "Hay varias personas con ese nombre; pide al usuario que elija.", opciones: encontrados.map(persona) }
    const empleado = encontrados[0]
    const anterior = lockers.find(l => l.employee_id === empleado.id)?.numero ?? null
    const genero = tallas.find(t => t.employee_id === empleado.id)?.genero
    const zona = zonaLocker(empleado.departamento, genero)
    if (!zona) return { error: `${persona(empleado)}: ${motivoSinZona(empleado.departamento, genero)}.` }

    let numero = texto(args.locker).replace(/\D/g, "")
    if (numero) {
      const n = Number(numero)
      if (!Number.isInteger(n) || n < 1 || n > 999) return { error: "El locker debe ser un número del 1 al 999." }
      numero = String(n)
      // Solo cuenta el de su zona: el mismo número en otra zona es otro locker.
      const ocupado = lockers.find(l => Number(l.numero) === n && l.zona === zona && l.employee_id && l.employee_id !== empleado.id)
      if (ocupado) {
        const dueno = empleados.find(e => e.id === ocupado.employee_id)
        return { error: `El locker ${numero} ya está ocupado${dueno ? ` por ${persona(dueno)}` : ""}.` }
      }
    } else {
      const libre = lockers.filter(l => !l.employee_id && l.zona === zona).map(l => l.numero).sort((a, b) => Number(a) - Number(b))[0]
      if (!libre) return { error: `${zona} no tiene lockers libres registrados; pide al usuario un número.` }
      numero = libre
    }
    if (anterior && Number(anterior) === Number(numero)) return { aviso: `${persona(empleado)} ya tiene el locker ${anterior}.` }

    const propuestas = ctx.widgets.lockers ?? []
    if (propuestas.length >= 3) return { error: "Ya hay 3 lockers por confirmar en esta respuesta." }
    ctx.widgets.lockers = [...propuestas, {
      id: `lck_${Date.now()}_${propuestas.length + 1}`,
      employee_id: empleado.id,
      numero_empleado: empleado.numero,
      nombre: empleado.nombre,
      departamento: empleado.departamento,
      locker: numero,
      anterior,
    }]
    return {
      tarjeta_para_confirmar: true,
      empleado: persona(empleado),
      locker: numero,
      zona,
      libera: anterior,
      nota: "Aún no se asigna: dile al usuario que revise la tarjeta y pulse Confirmar.",
    }
  },
}

export const herramientasLockersUniformes: readonly ToolDefinition[] = [consultarLockers, consultarUniformes, proponerLocker]
