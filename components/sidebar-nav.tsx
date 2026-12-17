"use client"

import { useMemo } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion"
import { LinkPendingIcon } from "@/components/ui/link-pending-icon"
import { Pista } from "@/components/ui/tooltip"
import { SIDEBAR_GROUP_TRIGGER, SIDEBAR_ICON } from "@/components/sidebar-density"
import { SidebarRowContent, sidebarRowClass } from "@/components/sidebar-row"
import { cn } from "@/lib/utils"
import { findActiveLeaf, getWorkspaceNavSections, type NavLeaf, type WorkspaceId } from "@/lib/navigation"
import { useOpenNavGroup } from "@/lib/hooks/useOpenNavGroup"
import { useRole } from "@/lib/hooks/useRole"
import type { ConteoBarra } from "@/lib/hooks/useConteosBarra"
import { confirmUnsavedChanges, hasUnsavedChanges } from "@/lib/unsaved-changes"

interface VisibleSection {
  label: string
  collapsible: boolean
  items: NavLeaf[]
}

/**
 * Rutas del espacio que el rol puede abrir: sueltas (en su orden) y grupos (alfabéticos), con la
 * ruta y el grupo actuales. Lo usan la barra lateral y la barra superior.
 */
export function useNavVisible(workspace: WorkspaceId, pathname: string) {
  const { role, canAccess } = useRole()
  return useMemo(() => {
    const sections: VisibleSection[] = getWorkspaceNavSections(workspace)
      .map((section) => {
        const items = section.items.filter(
          (leaf) => canAccess(leaf.href) && (!leaf.onlyRoles || leaf.onlyRoles.includes(role)),
        )
        return {
          label: section.label,
          collapsible: section.collapsible === true,
          // Dentro de un grupo, alfabético; las rutas sueltas conservan su orden.
          items: section.collapsible
            ? items.sort((a, b) => a.label.localeCompare(b.label, "es", { sensitivity: "base" }))
            : items,
        }
      })
      .filter((section) => section.items.length > 0)
    const active = findActiveLeaf(sections.flatMap((section) => section.items), pathname)
    return {
      flat: sections.filter((section) => !section.collapsible).flatMap((section) => section.items),
      groups: sections.filter((section) => section.collapsible),
      activeHref: active?.href,
      activeGroup: active && sections.find((section) => section.collapsible && section.items.includes(active))?.label,
    }
  }, [workspace, canAccess, role, pathname])
}

function NavLink({
  leaf,
  active,
  conteo,
  onNavigate,
}: {
  leaf: NavLeaf
  active: boolean
  /** Trabajo pendiente de la ruta: cifra discreta a la derecha, con la explicación en la pista. */
  conteo?: ConteoBarra
  onNavigate?: () => void
}) {
  const router = useRouter()

  return (
    <Link
      href={leaf.href}
      // Con una captura sin guardar se confirma antes de salir; el menú móvil
      // solo se cierra si de verdad se navega.
      onNavigate={(event) => {
        if (!hasUnsavedChanges()) return onNavigate?.()
        event.preventDefault()
        void confirmUnsavedChanges().then((confirmed) => {
          if (!confirmed) return
          onNavigate?.()
          router.push(leaf.href)
        })
      }}
      aria-current={active ? "page" : undefined}
      className={sidebarRowClass(active)}
    >
      <SidebarRowContent
        // Si la página tarda, el ícono pasa a spinner: el clic sí entró.
        icon={<LinkPendingIcon icon={leaf.icon} className={SIDEBAR_ICON} />}
        label={leaf.label}
        aside={conteo && conteo.n > 0 && (
          <Pista texto={conteo.texto} side="right">
            <span className={cn("shrink-0 pl-2 text-label-sm", conteo.urgente ? "text-destructive" : "text-muted-foreground")}>
              <span aria-hidden="true">{conteo.n}</span>
              <span className="sr-only">, {conteo.texto}</span>
            </span>
          </Pista>
        )}
      />
    </Link>
  )
}

function NavList({
  items,
  activeHref,
  conteos,
  onNavigate,
}: {
  items: NavLeaf[]
  activeHref: string | undefined
  conteos: Record<string, ConteoBarra>
  onNavigate?: () => void
}) {
  return (
    <ul className="space-y-0.5">
      {items.map((leaf) => (
        <li key={leaf.href}>
          <NavLink leaf={leaf} active={leaf.href === activeHref} conteo={conteos[leaf.href]} onNavigate={onNavigate} />
        </li>
      ))}
    </ul>
  )
}

/**
 * Navegación compartida por el panel de escritorio y el drawer móvil: rutas sueltas
 * arriba y después los grupos colapsables, en el orden de lib/navigation; las rutas
 * de cada grupo van en orden alfabético.
 * Cada rol ve solo las rutas que puede abrir.
 */
export function SidebarNav({
  pathname,
  onNavigate,
  workspace,
  conteos,
}: {
  pathname: string
  /** Al elegir una ruta en el menú móvil: lo cierra. */
  onNavigate?: () => void
  workspace: WorkspaceId
  /** Pendientes por ruta (useConteosBarra, en Sidebar). */
  conteos: Record<string, ConteoBarra>
}) {
  const { flat, groups, activeHref, activeGroup } = useNavVisible(workspace, pathname)

  // Acordeón: un grupo abierto a la vez; el de la página actual se abre al llegar a ella.
  const [openGroup, setOpenGroup] = useOpenNavGroup(activeGroup)

  return (
    <nav
      aria-label="Secciones"
      // Va con key={workspace}: al cambiar de espacio, las rutas nuevas entran con la extrusión corta.
      className="step-enter flex min-h-0 flex-1 flex-col gap-2 overflow-x-hidden overflow-y-auto px-3 pb-2"
    >
      {flat.length > 0 && (
        <NavList items={flat} activeHref={activeHref} conteos={conteos} onNavigate={onNavigate} />
      )}
      {groups.length > 0 && (
        <Accordion
          type="single"
          collapsible
          value={openGroup}
          onValueChange={setOpenGroup}
          className="flex flex-col gap-1"
        >
          {groups.map((group) => {
            // Cerrado, el grupo de la página actual lo dice en su título: sigue sabiéndose dónde estás.
            const contieneActual = group.label === activeGroup && openGroup !== group.label
            return (
            <AccordionItem key={group.label} value={group.label} className="border-0">
              <AccordionTrigger
                className={cn(
                  SIDEBAR_GROUP_TRIGGER,
                  "rounded-md py-0 hover:bg-row-hover hover:no-underline",
                  contieneActual ? "text-primary-text" : "text-muted-foreground hover:text-foreground",
                )}
              >
                <span>
                  {group.label}
                  {contieneActual && <span className="sr-only">, contiene la página actual</span>}
                </span>
              </AccordionTrigger>
              <AccordionContent className="pb-1">
                <NavList items={group.items} activeHref={activeHref} conteos={conteos} onNavigate={onNavigate} />
              </AccordionContent>
            </AccordionItem>
            )
          })}
        </Accordion>
      )}
    </nav>
  )
}
