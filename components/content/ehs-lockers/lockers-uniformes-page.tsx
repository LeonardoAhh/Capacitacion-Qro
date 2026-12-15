"use client"

import { useCallback, useEffect, useState } from "react"
import { BadgeAlert, KeyRound, RotateCw, Shirt } from "lucide-react"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { SectionNavLayout, type SectionNavItem } from "@/components/ui/section-nav-layout"
import { Skeleton } from "@/components/ui/skeleton"
import { useCatalogoOrganizacional } from "@/lib/hooks/useCatalogoOrganizacional"
import { useRole } from "@/lib/hooks/useRole"
import { loadLockersWorkspaceData, type LockersWorkspaceData } from "./lockers-data"
import { LockersTab } from "./lockers-tab"
import { UniformStockTab } from "./uniform-stock-tab"

type LockersSection = "lockers" | "stock"

const SECCIONES: readonly SectionNavItem<LockersSection>[] = [
  { id: "lockers", label: "Lockers y tallas", icon: KeyRound },
  { id: "stock", label: "Stock de uniformes", icon: Shirt },
]

function LoadingSkeleton() {
  return (
    <div role="status" aria-label="Cargando lockers y uniformes" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Skeleton className="h-(--control-height-sm) w-64 rounded-md" />
        <Skeleton className="h-(--control-height-sm) w-40 rounded-md" />
      </div>
      <Card className="space-y-2 p-(--card-padding)">
        {Array.from({ length: 8 }).map((_, i) => (
          <Skeleton key={i} className="h-(--control-height) w-full rounded-md" />
        ))}
      </Card>
    </div>
  )
}

export function LockersUniformesPage() {
  const { canManageLockers: canEdit } = useRole()
  const { catalogo } = useCatalogoOrganizacional()
  const [section, setSection] = useState<LockersSection>("lockers")
  const [data, setData] = useState<LockersWorkspaceData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")

  const refresh = useCallback(async () => {
    try {
      const next = await loadLockersWorkspaceData()
      setData(next)
      setError("")
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo cargar la información de lockers y uniformes.")
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- refresh solo cambia el estado después del await; el análisis no lo distingue.
    void refresh()
  }, [refresh])

  return (
    <SectionNavLayout
      label="Apartados de lockers y uniformes"
      items={SECCIONES}
      value={section}
      onValueChange={setSection}
    >
      {loading && !data ? (
        <LoadingSkeleton />
      ) : error && !data ? (
        <Alert variant="destructive">
          <BadgeAlert className="size-4" aria-hidden="true" />
          <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
            <span>{error}</span>
            <Button type="button" variant="outline" size="sm" onClick={refresh}>
              <RotateCw className="size-3.5" aria-hidden="true" />
              Reintentar
            </Button>
          </AlertDescription>
        </Alert>
      ) : data ? (
        section === "lockers" ? (
          <LockersTab
            employees={data.employees}
            lockers={data.lockers}
            sizes={data.sizes}
            stock={data.stock}
            deliveries={data.deliveries}
            departmentRules={data.departmentRules}
            tipoPorPuesto={catalogo.tipoPorPuesto}
            canEdit={canEdit}
            onRefresh={refresh}
          />
        ) : (
          <UniformStockTab
            employees={data.employees}
            sizes={data.sizes}
            stock={data.stock}
            deliveries={data.deliveries}
            departmentRules={data.departmentRules}
            tipoPorPuesto={catalogo.tipoPorPuesto}
            canEdit={canEdit}
            onRefresh={refresh}
          />
        )
      ) : null}
    </SectionNavLayout>
  )
}
