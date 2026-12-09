import { Plus } from "lucide-react"
import { Button } from "@/components/ui/button"

export function BotonNuevo({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <Button size="sm" className="touch-target" onClick={onClick} aria-label={label}>
      <Plus aria-hidden="true" />
      <span className="hidden @3xl:inline">{label}</span>
    </Button>
  )
}
