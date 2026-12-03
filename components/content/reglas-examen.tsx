"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import { BadgeAlert, BadgeCheck, Search } from "lucide-react"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Card } from "@/components/ui/card"
import { HeaderSearch } from "@/components/ui/header-search"
import { Input } from "@/components/ui/input"
import { Skeleton } from "@/components/ui/skeleton"
import { Spinner } from "@/components/ui/spinner"
import { Switch } from "@/components/ui/switch"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { TabsToolbar } from "@/components/ui/tabs-toolbar"
import { useCatalogoOrganizacional } from "@/lib/hooks/useCatalogoOrganizacional"
import {
  TRANSICION_LABEL,
  TRANSICION_ORDEN,
  useReglasCRUD,
  type ReglaExamen,
  type TransicionKey,
} from "@/lib/hooks/useGeneradorExamen"
import { useRole } from "@/lib/hooks"
import { notify } from "@/lib/notify"
import { describeSupabaseError } from "@/lib/supabase/errors"
import { nombrePropio } from "@/lib/texto/nombre-propio"
import { cn } from "@/lib/utils"

const HEAD = "whitespace-nowrap text-eyebrow uppercase"
const DEFAULT_PREGUNTAS = 20
const MIN_PREGUNTAS = 1
const MAX_PREGUNTAS = 200

const claveDep = (dep: string) => dep.trim().toUpperCase()
const cellKey = (dep: string, t: TransicionKey) => `${claveDep(dep)}__${t}`

/**
 * Reglas de exámenes por departamento y transición (D → C, C → B, B → A).
 * Cada fila es un departamento; activar un interruptor o cambiar el número guarda al instante.
 */
export default function ReglasExamenContent() {
  const { isReadOnly } = useRole()
  const { reglas, loading: reglasLoading, error, guardar, toggleActivo } = useReglasCRUD()
  const { catalogo, loading: catalogoLoading } = useCatalogoOrganizacional()
  const loading = reglasLoading || catalogoLoading

  const [filter, setFilter] = useState("")
  const [drafts, setDrafts] = useState<Record<string, string>>({})
  const [savingKeys, setSavingKeys] = useState<Record<string, boolean>>({})
  const [savedKeys, setSavedKeys] = useState<Record<string, boolean>>({})
  const timers = useRef<Record<string, number>>({})

  useEffect(() => {
    const active = timers.current
    return () => {
      for (const id of Object.values(active)) window.clearTimeout(id)
    }
  }, [])

  const reglasPorCelda = useMemo(() => {
    const mapa = new Map<string, ReglaExamen>()
    for (const regla of reglas) {
      mapa.set(cellKey(regla.departamento, regla.transicion), regla)
    }
    return mapa
  }, [reglas])

  const filteredDeps = useMemo(() => {
    const departamentos = Object.keys(catalogo.jerarquia)
    const q = filter.trim().toLowerCase()
    if (!q) return departamentos
    return departamentos.filter(dep => dep.toLowerCase().includes(q))
  }, [catalogo.jerarquia, filter])

  const markSaved = (key: string) => {
    setSavedKeys(prev => ({ ...prev, [key]: true }))
    window.clearTimeout(timers.current[key])
    timers.current[key] = window.setTimeout(() => {
      setSavedKeys(prev => {
        if (!prev[key]) return prev
        const next = { ...prev }
        delete next[key]
        return next
      })
    }, 1600)
  }

  const clearDraft = (key: string) => {
    setDrafts(prev => {
      if (!(key in prev)) return prev
      const next = { ...prev }
      delete next[key]
      return next
    })
  }

  const runSave = async (key: string, action: () => Promise<void>, fallbackError: string) => {
    setSavingKeys(prev => ({ ...prev, [key]: true }))
    try {
      await action()
      markSaved(key)
    } catch (cause) {
      notify.error(describeSupabaseError(cause, fallbackError))
    } finally {
      setSavingKeys(prev => {
        const next = { ...prev }
        delete next[key]
        return next
      })
    }
  }

  const handleToggle = (dep: string, t: TransicionKey, nextActivo: boolean) => {
    const key = cellKey(dep, t)
    if (savingKeys[key]) return
    const regla = reglasPorCelda.get(key)
    if (regla) {
      void runSave(key, () => toggleActivo(regla.id, nextActivo), "No se pudo actualizar la regla")
      return
    }
    if (nextActivo) {
      const parsed = Number.parseInt(drafts[key] ?? "", 10)
      const cantidad = Number.isInteger(parsed) && parsed >= MIN_PREGUNTAS && parsed <= MAX_PREGUNTAS
        ? parsed
        : DEFAULT_PREGUNTAS
      void runSave(
        key,
        async () => {
          await guardar(dep, t, cantidad)
          clearDraft(key)
        },
        "No se pudo activar la regla",
      )
    }
  }

  const commitCount = (dep: string, t: TransicionKey) => {
    const key = cellKey(dep, t)
    const raw = drafts[key]
    if (raw === undefined) return

    const regla = reglasPorCelda.get(key)
    const parsed = Number.parseInt(raw.trim(), 10)
    if (!Number.isInteger(parsed)) {
      clearDraft(key)
      return
    }
    const clamped = Math.min(MAX_PREGUNTAS, Math.max(MIN_PREGUNTAS, parsed))
    if (regla && regla.num_preguntas === clamped) {
      clearDraft(key)
      return
    }

    void runSave(
      key,
      async () => {
        await guardar(dep, t, clamped)
        clearDraft(key)
      },
      "No se pudo guardar el número de preguntas",
    )
  }

  return (
    <div className="space-y-4">
      <TabsToolbar>
        <HeaderSearch
          label="Filtrar departamento"
          placeholder="Filtrar departamento…"
          value={filter}
          onValueChange={setFilter}
        />
      </TabsToolbar>

      {error && (
        <Alert variant="destructive">
          <BadgeAlert aria-hidden="true" className="size-4" />
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      {!loading && filteredDeps.length > 0 && (
        <p className="text-body-sm text-muted-foreground">
          Activa cada transición y define cuántas preguntas aleatorias incluye el examen. Los cambios se guardan al salir del campo.
        </p>
      )}

      {loading ? (
        <Card className="overflow-hidden">
          <Table aria-label="Cargando reglas" aria-busy="true" className="min-w-176 table-fixed">
            <TableHeader className="bg-muted/50">
              <TableRow className="hover:bg-transparent">
                <TableHead scope="col" className={HEAD}>Departamento</TableHead>
                {TRANSICION_ORDEN.map(t => (
                  <TableHead key={t} scope="col" className={cn(HEAD, "w-44")}>{TRANSICION_LABEL[t]}</TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {Array.from({ length: 8 }, (_, index) => (
                <TableRow key={index} aria-hidden="true" className="hover:bg-transparent">
                  <TableCell><Skeleton className="h-4 w-44 max-w-full" /></TableCell>
                  {TRANSICION_ORDEN.map(t => (
                    <TableCell key={t} className="w-44">
                      <div className="flex items-center gap-2">
                        <Skeleton className="h-5 w-9 rounded-md" />
                        <Skeleton className="h-8 w-16 rounded-md" />
                      </div>
                    </TableCell>
                  ))}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      ) : filteredDeps.length === 0 ? (
        <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed px-(--card-padding) py-12 text-center">
          <Search aria-hidden="true" className="size-6 text-muted-foreground" />
          <p className="text-label-sm text-foreground">Sin coincidencias</p>
          <p className="text-body-sm text-muted-foreground">
            Ningún departamento coincide con &quot;{filter}&quot;.
          </p>
        </div>
      ) : (
        <Card className="overflow-hidden">
          <Table className="min-w-176 table-fixed">
            <caption className="sr-only">Reglas de preguntas aleatorias por departamento y transición</caption>
            <TableHeader className="bg-muted/50">
              <TableRow className="hover:bg-transparent">
                <TableHead scope="col" className={HEAD}>Departamento</TableHead>
                {TRANSICION_ORDEN.map(t => (
                  <TableHead key={t} scope="col" className={cn(HEAD, "w-44")}>
                    {TRANSICION_LABEL[t]}
                  </TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredDeps.map(dep => {
                const depLabel = nombrePropio(dep)
                return (
                  <TableRow key={dep}>
                    <TableCell className="truncate text-label-sm text-foreground">
                      {depLabel}
                    </TableCell>
                    {TRANSICION_ORDEN.map(t => {
                      const key = cellKey(dep, t)
                      const regla = reglasPorCelda.get(key)
                      const activa = Boolean(regla?.activo)
                      const isSaving = Boolean(savingKeys[key])
                      const isSaved = Boolean(savedKeys[key])
                      const value = drafts[key] ?? String(regla?.num_preguntas ?? DEFAULT_PREGUNTAS)

                      return (
                        <TableCell key={t} className="w-44 py-2">
                          <div className="flex items-center gap-2">
                            <Switch
                              checked={activa}
                              onCheckedChange={checked => handleToggle(dep, t, checked)}
                              disabled={isReadOnly || isSaving}
                              aria-label={`${activa ? "Desactivar" : "Activar"} ${TRANSICION_LABEL[t]} en ${depLabel}`}
                              className="shrink-0"
                            />
                            <Input
                              type="number"
                              inputMode="numeric"
                              min={MIN_PREGUNTAS}
                              max={MAX_PREGUNTAS}
                              value={value}
                              onChange={event => setDrafts(prev => ({ ...prev, [key]: event.target.value }))}
                              onBlur={() => commitCount(dep, t)}
                              onKeyDown={event => {
                                if (event.key === "Enter") {
                                  event.preventDefault()
                                  event.currentTarget.blur()
                                } else if (event.key === "Escape") {
                                  clearDraft(key)
                                  event.currentTarget.blur()
                                }
                              }}
                              aria-label={`Preguntas para ${depLabel} ${TRANSICION_LABEL[t]}`}
                              disabled={isReadOnly || !activa || isSaving}
                              className={cn(
                                "w-16 text-center tabular-nums md:h-(--control-height-sm)",
                                !activa && "opacity-50",
                              )}
                            />
                            <span className="flex size-4 shrink-0 items-center justify-center" aria-live="polite">
                              {isSaving ? (
                                <Spinner className="size-3.5 text-muted-foreground" label="Guardando" />
                              ) : isSaved ? (
                                <BadgeCheck className="size-3.5 text-success" aria-label="Guardado" />
                              ) : null}
                            </span>
                          </div>
                        </TableCell>
                      )
                    })}
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        </Card>
      )}
    </div>
  )
}
