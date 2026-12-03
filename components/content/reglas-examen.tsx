"use client"

import { Spinner } from "@/components/ui/spinner"
import { useMemo, useState } from "react"
import { BadgeAlert, Save, Search } from "lucide-react"
import { Skeleton } from "@/components/ui/skeleton"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { HeaderSearch } from "@/components/ui/header-search"
import { TabsToolbar } from "@/components/ui/tabs-toolbar"
import { Button } from "@/components/ui/button"
import { Switch } from "@/components/ui/switch"
import { Badge } from "@/components/ui/badge"
import { useReglasCRUD, TRANSICION_LABEL, TRANSICION_ORDEN } from "@/lib/hooks/useGeneradorExamen"
import { useRole } from "@/lib/hooks"
import type { TransicionKey } from "@/lib/hooks/useGeneradorExamen"
import { useCatalogoOrganizacional } from "@/lib/hooks/useCatalogoOrganizacional"
import { Alert, AlertDescription } from "@/components/ui/alert"

// Tarjeta opaca; el tono va en el borde: D→C aviso, C→B info, B→A final.
const TRANSICION_COLOR: Record<TransicionKey, string> = {
  D_C: "border-warning bg-card",
  C_B: "border-info bg-card",
  B_A: "border-success bg-card",
}

export default function ReglasExamenContent() {
  const { isReadOnly } = useRole()
  const { reglas, loading: reglasLoading, error, guardar, toggleActivo } = useReglasCRUD()
  const { catalogo, loading: catalogoLoading } = useCatalogoOrganizacional()
  const loading = reglasLoading || catalogoLoading
  const [saving, setSaving] = useState<string | null>(null) // "DEP_TRANSICION"
  const [editValues, setEditValues] = useState<Record<string, number>>({})
  const [filter, setFilter] = useState("")

  const filteredDeps = useMemo(() => {
    const departamentos = Object.keys(catalogo.jerarquia)
    const q = filter.trim().toLowerCase()
    if (!q) return departamentos
    return departamentos.filter((d) => d.toLowerCase().includes(q))
  }, [catalogo, filter])

  const getKey = (dep: string, t: TransicionKey) => `${dep}__${t}`

  const getRegla = (dep: string, t: TransicionKey) =>
    reglas.find((r) => r.departamento === dep && r.transicion === t)

  const getValue = (dep: string, t: TransicionKey): number => {
    const k = getKey(dep, t)
    if (editValues[k] !== undefined) return editValues[k]
    return getRegla(dep, t)?.num_preguntas ?? 20
  }

  const handleChange = (dep: string, t: TransicionKey, val: string) => {
    const n = parseInt(val)
    if (isNaN(n) || n < 1) return
    setEditValues((prev) => ({ ...prev, [getKey(dep, t)]: n }))
  }

  const handleSave = async (dep: string, t: TransicionKey) => {
    const k = getKey(dep, t)
    const val = editValues[k]
    if (val === undefined) return
    setSaving(k)
    try {
      await guardar(dep, t, val)
      setEditValues((prev) => {
        const next = { ...prev }
        delete next[k]
        return next
      })
    } catch {
      // error visible en la UI
    } finally {
      setSaving(null)
    }
  }

  const isDirty = (dep: string, t: TransicionKey) =>
    editValues[getKey(dep, t)] !== undefined

  if (loading) {
    return (
      // Misma rejilla que las tarjetas de departamento.
      <div role="status" aria-label="Cargando reglas" className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="h-48 rounded-xl" />)}
      </div>
    )
  }

  return (
    <div className="space-y-4">

      {error && <Alert variant="destructive"><BadgeAlert aria-hidden="true" className="size-4" /><AlertDescription>{error}</AlertDescription></Alert>}

      {/* Filtro en la línea de las pestañas; filtra en vivo, sin consultar. */}
      <TabsToolbar>
        <HeaderSearch
          label="Filtrar departamento"
          placeholder="Filtrar departamento…"
          value={filter}
          onValueChange={setFilter}
        />
      </TabsToolbar>

      {filteredDeps.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-16 text-muted-foreground">
          <Search aria-hidden="true" className="mb-3 size-10" />
          <p className="text-label-sm">Sin coincidencias</p>
          <p className="text-body-md mt-1">Ningún departamento coincide con &quot;{filter}&quot;.</p>
        </div>
      ) : (
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {filteredDeps.map((dep) => (
          <Card key={dep}>
            <CardHeader className="pb-2 pt-4 px-4">
              <CardTitle className="text-label-sm">{dep}</CardTitle>
            </CardHeader>
            <CardContent className="px-4 pb-4 space-y-2">
              {TRANSICION_ORDEN.map((t) => {
                const regla = getRegla(dep, t)
                const key = getKey(dep, t)
                const dirty = isDirty(dep, t)
                const isSaving = saving === key

                return (
                  <div
                    key={t}
                    className={`rounded-xl border px-3 py-2 transition-opacity ${TRANSICION_COLOR[t]} ${regla && !regla.activo ? "opacity-50" : ""}`}
                  >
                    {/* Fila superior: toggle + etiqueta + estado */}
                    <div className="flex items-center gap-2 mb-1.5">
                      <Switch
                        checked={regla?.activo ?? true}
                        onCheckedChange={(v) => regla && toggleActivo(regla.id, v)}
                        disabled={isReadOnly || !regla}
                        className="shrink-0"
                      />
                      <span className="flex-1 text-label-sm">{TRANSICION_LABEL[t]}</span>
                      {dirty ? (
                        <Button
                          size="icon-sm"
                          onClick={() => handleSave(dep, t)}
                          disabled={isReadOnly || isSaving}
                          aria-label="Guardar"
                          title="Guardar"
                        >
                          {isSaving ? (
                            <Spinner className="size-3" />
                          ) : (
                            <Save aria-hidden="true" className="size-3" />
                          )}
                        </Button>
                      ) : (
                        <Badge variant="outline" size="sm" className="shrink-0">
                          {regla ? "Guardado" : "Sin regla"}
                        </Badge>
                      )}
                    </div>

                    {/* Fila inferior: input + label */}
                    <div className="flex items-center gap-2 ml-10">
                      <Input
                        type="number"
                        min={1}
                        max={200}
                        value={getValue(dep, t)}
                        onChange={(e) => handleChange(dep, t, e.target.value)}
                        aria-label={`Preguntas para ${dep} ${TRANSICION_LABEL[t]}`}
                        className="h-(--control-height-sm) w-24 text-center text-body-md"
                        disabled={regla && !regla.activo}
                      />
                      <span className="text-body-sm text-muted-foreground">preguntas aleatorias</span>
                    </div>
                  </div>
                )
              })}
            </CardContent>
          </Card>
        ))}
      </div>
      )}
    </div>
  )
}
