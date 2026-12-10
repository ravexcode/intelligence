import { Chip } from "@/design-system/Chip";

/**
 * Superficies de origen del contrato (../backend/src/common/actor.ts y schemas de
 * issues/reviews/workflows). La web no tiene superficie propia: llega como `api`.
 */
export type Origin = "api" | "web" | "zed" | "mcp" | "agent" | "webhook" | "worker" | "system";

const LABELS: Record<Origin, string> = {
  api: "Web",
  web: "Web",
  zed: "Zed",
  mcp: "MCP",
  agent: "Agente",
  webhook: "GitHub",
  worker: "Sistema",
  system: "Sistema",
};

export function originLabel(origin: Origin | string): string {
  return LABELS[origin as Origin] ?? "Desconocido";
}

export interface OriginChipProps {
  origin: Origin | string;
  class?: string;
}

/** Chip de origen: web, Zed, MCP, agente. Lo creado fuera de la web se ve igual. */
export function OriginChip({ origin, class: className }: OriginChipProps) {
  return (
    <Chip variant="hairline" class={className ? `ds-origin ${className}` : "ds-origin"}>
      <span class="ds-visually-hidden">Origen: </span>
      {originLabel(origin)}
    </Chip>
  );
}
