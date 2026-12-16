"use client"

import { nombrePropio } from "@/lib/texto/nombre-propio"
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react"
import { BookOpen, BadgeAlert, ClipboardList, FileText, RotateCw } from "lucide-react"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { AutoHeight } from "@/components/ui/auto-height"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { CursosRequeridos, HistorialCursos } from "@/components/content/cap-matriz-cursos"
import { FichaLateral } from "@/components/content/ficha-lateral"
import { descargarMatrizPdf } from "@/lib/capacitacion/matriz-pdf"
import { useCapacitacion } from "@/lib/hooks"
import { getLatestEmployeeCourseAttempts } from "@/lib/hooks/useCapacitacion"
import type { Employee, EmployeeCourse, EmployeeProgress } from "@/lib/hooks"
import { notify } from "@/lib/notify"
import { supabase } from "@/lib/supabase/client"
import { describeSupabaseError } from "@/lib/supabase/errors"

interface MatrizData {
  courses: EmployeeCourse[]
  progress: EmployeeProgress
}

type Estado =
  | { status: "loading" }
  | { status: "error"; message: string }
  | ({ status: "ready" } & MatrizData)

const CACHE_TTL_MS = 60_000
const matrizCache = new Map<string, { data: MatrizData; at: number }>()
let authResetRegistered = false

function ensureCacheAuthReset() {
  if (authResetRegistered || typeof window === "undefined") return
  authResetRegistered = true
  supabase.auth.onAuthStateChange((event) => {
    if (event === "SIGNED_OUT") matrizCache.clear()
  })
}

const SKELETON_ROW_WIDTHS = ["w-52", "w-44", "w-60", "w-48", "w-56", "w-40"] as const

function CourseListSkeleton() {
  return (
    <div
      role="status"
      aria-label="Cargando matriz de capacitación"
      className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card"
    >
      {SKELETON_ROW_WIDTHS.map((width, index) => (
        <div key={index} className="flex min-h-(--control-height) items-center gap-3 px-4 py-2">
          <Skeleton className="size-4 shrink-0 rounded-sm" />
          <Skeleton className={`h-4 max-w-[65%] flex-1 ${width}`} />
          <Skeleton className="hidden h-3.5 w-20 shrink-0 sm:block" />
          <Skeleton className="h-6 w-8 shrink-0 rounded-md" />
        </div>
      ))}
    </div>
  )
}

/**
 * Matriz de capacitación en la ficha junto a la tabla: otra fila la cambia sin cerrarla y las
 * pestañas alternan entre Requeridos e Historial.
 */
export function CapMatrizModal({ employee, open, onClose }: {
  employee: Employee
  open: boolean
  onClose: () => void
}) {
  const [tab, setTab] = useState<"requeridos" | "historial">("requeridos")
  const [descargandoPdf, setDescargandoPdf] = useState(false)
  const cachedInitial = matrizCache.get(employee.id)
  const [estado, setEstado] = useState<Estado>(() =>
    cachedInitial ? { status: "ready", ...cachedInitial.data } : { status: "loading" },
  )

  const capacitacion = useCapacitacion()
  const capacitacionRef = useRef(capacitacion)
  useLayoutEffect(() => { capacitacionRef.current = capacitacion })
  const requestIdRef = useRef(0)

  // Al cambiar de empleado, parte de su caché si existe sin esperar al efecto.
  const [estadoDe, setEstadoDe] = useState(employee.id)
  if (estadoDe !== employee.id) {
    setEstadoDe(employee.id)
    setEstado(cachedInitial ? { status: "ready", ...cachedInitial.data } : { status: "loading" })
  }

  const cargar = useCallback(async (force = false) => {
    const requestId = ++requestIdRef.current
    const cached = matrizCache.get(employee.id)
    if (!force && cached && Date.now() - cached.at < CACHE_TTL_MS) return

    const { fetchEmployeeCourses, fetchEmployeeProgress } = capacitacionRef.current
    const rawCourses = await fetchEmployeeCourses(employee.id)
    if (requestId !== requestIdRef.current) return

    const progress = await fetchEmployeeProgress(employee, Promise.resolve(rawCourses))
    if (requestId !== requestIdRef.current) return

    const readyData: MatrizData = {
      courses: getLatestEmployeeCourseAttempts(rawCourses),
      progress,
    }
    matrizCache.set(employee.id, { data: readyData, at: Date.now() })
    setEstado({ status: "ready", ...readyData })
  }, [employee])

  useEffect(() => {
    ensureCacheAuthReset()
    let active = true
    cargar(false).catch(cause => {
      if (active) {
        setEstado({
          status: "error",
          message: describeSupabaseError(cause, "No se pudo cargar la matriz"),
        })
      }
    })
    return () => {
      active = false
      requestIdRef.current += 1
    }
  }, [cargar])

  const ready = estado.status === "ready" ? estado : null
  const porcentaje = ready && ready.progress.totalRequired > 0
    ? Math.round((ready.progress.aprobados / ready.progress.totalRequired) * 100)
    : null
  const heading = employee.numero ? `Empleado ${employee.numero}` : nombrePropio(employee.nombre)

  const handleDownloadPdf = async () => {
    if (!ready || descargandoPdf) return
    setDescargandoPdf(true)
    try {
      await descargarMatrizPdf(employee, ready.progress)
      notify.success("Reporte generado")
    } catch (cause) {
      console.error(cause)
      notify.error("No se pudo generar el reporte")
    } finally {
      setDescargandoPdf(false)
    }
  }

  return (
    <FichaLateral open={open} titulo={heading} onClose={onClose}>
      <div className="p-(--card-padding)">
        <Tabs value={tab} onValueChange={value => setTab(value as "requeridos" | "historial")}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <TabsList aria-label="Apartados de la matriz de capacitación">
              <TabsTrigger value="requeridos">
                <ClipboardList aria-hidden="true" />
                Requeridos
              </TabsTrigger>
              <TabsTrigger value="historial">
                <BookOpen aria-hidden="true" />
                Historial
              </TabsTrigger>
            </TabsList>
            {ready && (
              <div className="flex items-center gap-3">
                {ready.progress.positionFound && porcentaje !== null && (
                  <span className="text-label-sm text-foreground" aria-label={`Avance de cursos requeridos: ${porcentaje}%`}>
                    {porcentaje}%
                  </span>
                )}
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  loading={descargandoPdf}
                  onClick={() => void handleDownloadPdf()}
                >
                  <FileText aria-hidden="true" />
                  Descargar PDF
                </Button>
              </div>
            )}
          </div>

          <div className="mt-4">
            <AutoHeight>
              {estado.status === "loading" ? (
                <CourseListSkeleton />
              ) : estado.status === "error" ? (
                <Alert variant="destructive" className="flex flex-wrap items-center justify-between gap-3 [&>svg]:top-1/2 [&>svg]:-translate-y-1/2">
                  <BadgeAlert className="size-4" aria-hidden="true" />
                  <AlertDescription className="min-w-0 flex-1">{estado.message}</AlertDescription>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="shrink-0"
                    onClick={() => {
                      if (!matrizCache.get(employee.id)) setEstado({ status: "loading" })
                      void cargar(true).catch(cause => {
                        setEstado({
                          status: "error",
                          message: describeSupabaseError(cause, "No se pudo cargar la matriz"),
                        })
                      })
                    }}
                  >
                    <RotateCw aria-hidden="true" />Reintentar
                  </Button>
                </Alert>
              ) : (
                <>
                  <TabsContent value="requeridos" className="mt-0">
                    <CursosRequeridos progress={estado.progress} flat />
                  </TabsContent>
                  <TabsContent value="historial" className="mt-0">
                    <HistorialCursos courses={estado.courses} flat />
                  </TabsContent>
                </>
              )}
            </AutoHeight>
          </div>
        </Tabs>
      </div>
    </FichaLateral>
  )
}
