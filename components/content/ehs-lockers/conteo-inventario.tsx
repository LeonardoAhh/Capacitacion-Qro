"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import Link from "next/link"
import { ArrowLeft, ArrowRight, Check, ClipboardCheck } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { ChoiceToggle } from "@/components/ui/choice-toggle"
import { EmptyState } from "@/components/ui/empty-state"
import { ErrorState } from "@/components/ui/error-state"
import { Input } from "@/components/ui/input"
import { SkeletonList } from "@/components/ui/skeleton"
import { useRole } from "@/lib/hooks/useRole"
import { notify } from "@/lib/notify"
import { SAFETY_LOCKERS_PATH } from "@/lib/workspace-paths"
import { cn } from "@/lib/utils"
import {
  formatVariantLabel, loadUniformStock, STOCK_POOL_LABELS, updateUniformStockItem,
  type UniformStockPool, type UniformStockRow,
} from "./lockers-data"

type Modo = "conteo" | "entrada"
type Fase = "inicio" | "contando" | "resumen"

const MODOS = [
  { value: "conteo" as const, label: "Conteo físico" },
  { value: "entrada" as const, label: "Entrada de mercancía" },
]
const POOLS = (Object.keys(STOCK_POOL_LABELS) as UniformStockPool[]).map(value => ({ value, label: STOCK_POOL_LABELS[value] }))

/** Lo capturado vive en el celular hasta guardar: sin señal o al cerrar la app no se pierde. */
interface Borrador { captura: Record<string, number>; indice: number }
const claveBorrador = (pool: UniformStockPool, modo: Modo) => `conteo-inventario:${pool}:${modo}`
function leerBorrador(pool: UniformStockPool, modo: Modo): Borrador | null {
  try {
    const crudo = window.localStorage.getItem(claveBorrador(pool, modo))
    return crudo ? (JSON.parse(crudo) as Borrador) : null
  } catch {
    return null
  }
}

/**
 * Captura de inventario en la bodega, pensada para el celular: se elige el stock y si es conteo
 * físico (lo capturado reemplaza la existencia) o entrada de mercancía (se suma), se recorre un
 * artículo a la vez y al final se revisan las diferencias y se guarda todo junto.
 */
export function ConteoInventario() {
  const { canManageLockers, loading: rolCargando } = useRole()
  const [stock, setStock] = useState<UniformStockRow[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [pool, setPool] = useState<UniformStockPool>("ingreso")
  const [modo, setModo] = useState<Modo>("conteo")
  const [fase, setFase] = useState<Fase>("inicio")
  const [captura, setCaptura] = useState<Record<string, number>>({})
  const [indice, setIndice] = useState(0)
  const [guardando, setGuardando] = useState(false)
  const [pendiente, setPendiente] = useState<Borrador | null>(null)

  const cargar = () => loadUniformStock()
    .then(filas => { setStock(filas); setError(null) })
    .catch(err => setError(err instanceof Error ? err.message : "No se pudo cargar el stock."))
  useEffect(() => { void cargar() }, [])

  // Al elegir stock y modo, se avisa si hay un conteo sin guardar de esa combinación.
  // eslint-disable-next-line react-hooks/set-state-in-effect -- leer localStorage solo existe en el navegador.
  useEffect(() => { setPendiente(leerBorrador(pool, modo)) }, [pool, modo])

  // Cada cambio de la captura se guarda en el celular.
  useEffect(() => {
    if (fase === "inicio") return
    try { window.localStorage.setItem(claveBorrador(pool, modo), JSON.stringify({ captura, indice } satisfies Borrador)) } catch { /* sin almacenamiento */ }
  }, [captura, indice, fase, pool, modo])

  const articulos = useMemo(() => (stock ?? []).filter(row => row.inventario === pool), [stock, pool])

  const empezar = (borrador: Borrador | null) => {
    setCaptura(borrador?.captura ?? {})
    setIndice(Math.min(borrador?.indice ?? 0, Math.max(0, articulos.length - 1)))
    setFase("contando")
  }

  if (rolCargando || (!stock && !error)) return <SkeletonList label="Cargando el stock" />
  if (error) return <ErrorState fullScreen={false} title="No se pudo cargar el stock" description={error} primaryAction={{ label: "Reintentar", onClick: () => void cargar() }} />
  if (!canManageLockers) return <EmptyState title="Tu cuenta solo puede consultar el stock." description="Pide a quien administra lockers que capture el inventario." />

  if (fase === "inicio") {
    return (
      <div className="mx-auto max-w-md space-y-5">
        <ChoiceToggle id="conteo-pool" label="Stock" value={pool} options={POOLS} onChange={setPool} className="grid-cols-1 sm:grid-cols-3" />
        <ChoiceToggle id="conteo-modo" label="Qué vas a capturar" value={modo} options={MODOS} onChange={setModo} />
        <p className="text-body-sm text-muted-foreground">
          {modo === "conteo"
            ? "Escribe cuántas piezas hay de cada artículo: reemplaza la existencia del sistema. Lo que dejes vacío no cambia."
            : "Escribe cuántas piezas llegaron de cada artículo: se suman a la existencia. Lo que dejes vacío no cambia."}
        </p>
        {articulos.length === 0 ? (
          <EmptyState title={`No hay artículos registrados en ${STOCK_POOL_LABELS[pool]}.`} description="Se dan de alta en Stock de uniformes › Existencias." />
        ) : pendiente && Object.keys(pendiente.captura).length > 0 ? (
          <Card className="space-y-3 p-(--card-padding)">
            <p className="text-body-md text-foreground">Tienes {Object.keys(pendiente.captura).length} artículos capturados sin guardar.</p>
            <div className="grid grid-cols-2 gap-2">
              <Button type="button" variant="outline" onClick={() => { window.localStorage.removeItem(claveBorrador(pool, modo)); empezar(null) }}>Empezar de nuevo</Button>
              <Button type="button" onClick={() => empezar(pendiente)}>Continuar</Button>
            </div>
          </Card>
        ) : (
          <Button type="button" className="w-full" onClick={() => empezar(null)}>Empezar · {articulos.length} artículos</Button>
        )}
      </div>
    )
  }

  if (fase === "contando") {
    // Si el stock cambió y el índice quedó fuera, se queda en el último artículo.
    const actual = Math.min(indice, articulos.length - 1)
    const articulo = articulos[actual]
    return (
      <Contando
        key={articulo.id}
        articulo={articulo}
        indice={actual}
        total={articulos.length}
        modo={modo}
        valor={captura[articulo.id]}
        onValor={valor => setCaptura(actual => {
          const siguiente = { ...actual }
          if (valor === undefined) delete siguiente[articulo.id]
          else siguiente[articulo.id] = valor
          return siguiente
        })}
        onAnterior={() => setIndice(Math.max(0, actual - 1))}
        onSiguiente={() => actual + 1 < articulos.length ? setIndice(actual + 1) : setFase("resumen")}
        onRevisar={() => setFase("resumen")}
      />
    )
  }

  return <Resumen {...{ articulos, captura, modo, pool, guardando }} onVolver={() => setFase("contando")} onGuardar={guardar} />

  async function guardar() {
    setGuardando(true)
    try {
      // Entrada: se suma a la existencia más reciente, por si alguien entregó mientras contabas.
      const vigente = modo === "entrada" ? new Map((await loadUniformStock()).map(row => [row.id, row.cantidad])) : null
      const cambios = articulos.flatMap(row => {
        const capturado = captura[row.id]
        if (capturado === undefined) return []
        const nueva = modo === "conteo" ? capturado : (vigente?.get(row.id) ?? row.cantidad) + capturado
        return nueva === row.cantidad && modo === "conteo" ? [] : [{ id: row.id, cantidad: nueva }]
      })
      const resultados = await Promise.allSettled(cambios.map(c => updateUniformStockItem(c.id, { cantidad: c.cantidad })))
      const fallidos = cambios.filter((_, i) => resultados[i].status === "rejected").map(c => c.id)
      if (fallidos.length) {
        // Lo que no se guardó se queda en el borrador para reintentar.
        setCaptura(actual => Object.fromEntries(Object.entries(actual).filter(([id]) => fallidos.includes(id))))
        notify.error("Algunos artículos no se guardaron", { description: `${fallidos.length} de ${cambios.length}. Revisa la señal y guarda otra vez.` })
        return
      }
      window.localStorage.removeItem(claveBorrador(pool, modo))
      notify.success(modo === "conteo" ? "Conteo guardado" : "Entrada guardada", { description: `${cambios.length} artículos actualizados en ${STOCK_POOL_LABELS[pool]}` })
      setCaptura({})
      setIndice(0)
      setFase("inicio")
      setPendiente(null)
      void cargar()
    } finally {
      setGuardando(false)
    }
  }
}

function Contando({ articulo, indice, total, modo, valor, onValor, onAnterior, onSiguiente, onRevisar }: {
  articulo: UniformStockRow
  indice: number
  total: number
  modo: Modo
  valor: number | undefined
  onValor: (valor: number | undefined) => void
  onAnterior: () => void
  onSiguiente: () => void
  onRevisar: () => void
}) {
  const inputRef = useRef<HTMLInputElement>(null)
  useEffect(() => { inputRef.current?.focus() }, [])
  const { talla, ...resto } = articulo
  const ultimo = indice + 1 === total

  return (
    <div className="mx-auto max-w-md space-y-4">
      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-body-sm text-muted-foreground">
          <span className="tabular-nums">{indice + 1} de {total}</span>
          <button type="button" onClick={onRevisar} className="rounded-md text-primary-text underline-offset-4 hover:underline focus-inset">Revisar</button>
        </div>
        <div className="h-1 overflow-hidden rounded-full bg-muted" aria-hidden="true">
          <div className="h-full rounded-full bg-primary transition-[width] duration-(--motion-fast-duration)" style={{ width: `${((indice + 1) / total) * 100}%` }} />
        </div>
      </div>

      <Card className="space-y-4 p-(--card-padding)">
        <div>
          <p className="text-body-md text-muted-foreground">{formatVariantLabel({ ...resto, talla: "" })}</p>
          <p className="text-heading-xl text-foreground">Talla {talla}</p>
          <p className="text-body-sm tabular-nums text-muted-foreground">En sistema: {articulo.cantidad}</p>
        </div>
        <form onSubmit={event => { event.preventDefault(); onSiguiente() }} className="space-y-3">
          <label htmlFor="conteo-cantidad" className="sr-only">{modo === "conteo" ? "Cuántas hay" : "Cuántas llegaron"}</label>
          <Input
            ref={inputRef}
            id="conteo-cantidad"
            inputMode="numeric"
            enterKeyHint={ultimo ? "done" : "next"}
            autoComplete="off"
            placeholder={modo === "conteo" ? "¿Cuántas hay?" : "¿Cuántas llegaron?"}
            value={valor ?? ""}
            onChange={event => {
              const digitos = event.target.value.replace(/\D/g, "").slice(0, 5)
              onValor(digitos === "" ? undefined : Number(digitos))
            }}
            className="h-16 text-center text-heading-xl tabular-nums"
          />
          {modo === "conteo" && (
            <Button type="button" variant="outline" className="w-full" onClick={() => { onValor(articulo.cantidad); onSiguiente() }}>
              <Check aria-hidden="true" />Hay las mismas ({articulo.cantidad})
            </Button>
          )}
          <div className="grid grid-cols-2 gap-2">
            <Button type="button" variant="outline" disabled={indice === 0} onClick={onAnterior}>
              <ArrowLeft aria-hidden="true" />Anterior
            </Button>
            <Button type="submit">
              {ultimo ? <>Revisar<ClipboardCheck aria-hidden="true" /></> : <>Siguiente<ArrowRight aria-hidden="true" /></>}
            </Button>
          </div>
        </form>
      </Card>
    </div>
  )
}

function Resumen({ articulos, captura, modo, pool, guardando, onVolver, onGuardar }: {
  articulos: UniformStockRow[]
  captura: Record<string, number>
  modo: Modo
  pool: UniformStockPool
  guardando: boolean
  onVolver: () => void
  onGuardar: () => void
}) {
  const filas = articulos.flatMap(row => {
    const capturado = captura[row.id]
    if (capturado === undefined) return []
    const nueva = modo === "conteo" ? capturado : row.cantidad + capturado
    if (nueva === row.cantidad) return []
    return [{ row, nueva, diferencia: nueva - row.cantidad }]
  })
  const sinCapturar = articulos.filter(row => captura[row.id] === undefined).length

  return (
    <div className="mx-auto max-w-md space-y-4">
      <div>
        <h2 className="text-heading-md text-foreground">{modo === "conteo" ? "Diferencias del conteo" : "Entrada de mercancía"}</h2>
        <p className="text-body-sm text-muted-foreground">
          {STOCK_POOL_LABELS[pool]} · {filas.length} {filas.length === 1 ? "cambio" : "cambios"}
          {sinCapturar > 0 && ` · ${sinCapturar} sin capturar (no cambian)`}
        </p>
      </div>
      {filas.length === 0 ? (
        <EmptyState title="No hay cambios por guardar." description={modo === "conteo" ? "Todo coincide con el sistema." : "No capturaste piezas recibidas."} />
      ) : (
        <Card className="divide-y">
          {filas.map(({ row, nueva, diferencia }) => (
            <div key={row.id} className="flex items-center justify-between gap-3 px-(--card-padding) py-3">
              <p className="min-w-0 text-body-md text-foreground">{formatVariantLabel(row)}</p>
              <p className="shrink-0 text-right text-body-sm tabular-nums">
                <span className="text-muted-foreground">{row.cantidad} → </span>
                <span className="text-foreground">{nueva}</span>
                <span className={cn("ml-1.5", diferencia > 0 ? "text-success" : "text-destructive")}>{diferencia > 0 ? `+${diferencia}` : diferencia}</span>
              </p>
            </div>
          ))}
        </Card>
      )}
      <div className="grid grid-cols-2 gap-2">
        <Button type="button" variant="outline" onClick={onVolver} disabled={guardando}>
          <ArrowLeft aria-hidden="true" />Seguir
        </Button>
        <Button type="button" onClick={onGuardar} disabled={guardando || filas.length === 0}>
          {guardando ? "Guardando…" : `Guardar ${filas.length}`}
        </Button>
      </div>
      <Button asChild variant="ghost" className="w-full text-muted-foreground">
        <Link href={SAFETY_LOCKERS_PATH}>Volver a Lockers y Uniformes</Link>
      </Button>
    </div>
  )
}
