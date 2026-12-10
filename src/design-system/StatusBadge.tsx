import { cx } from "@/design-system/cx";

/** Estados del contrato (../backend/src/issues|workflows|reviews/schemas.ts). */
export type IssueStatus = "open" | "in_review" | "ready" | "closed";
export type RunStatus = "requested" | "queued" | "in_progress" | "completed";
export type ReviewDecision = "pending" | "approved" | "changes_requested";

/** Tono semántico. Se distingue por forma y texto, no solo por color. */
export type StatusTone = "neutral" | "progress" | "attention" | "success" | "failure" | "muted";

interface StatusInfo {
  label: string;
  tone: StatusTone;
}

const ISSUE: Record<IssueStatus, StatusInfo> = {
  open: { label: "Abierto", tone: "neutral" },
  in_review: { label: "En revisión", tone: "attention" },
  ready: { label: "Listo", tone: "success" },
  closed: { label: "Cerrado", tone: "muted" },
};

const RUN: Record<Exclude<RunStatus, "completed">, StatusInfo> = {
  requested: { label: "Solicitado", tone: "neutral" },
  queued: { label: "En cola", tone: "neutral" },
  in_progress: { label: "En curso", tone: "progress" },
};

/** `conclusion` es texto libre de GitHub; se mapean los valores conocidos. */
const RUN_CONCLUSION: Record<string, StatusInfo> = {
  success: { label: "Correcto", tone: "success" },
  failure: { label: "Fallido", tone: "failure" },
  timed_out: { label: "Tiempo agotado", tone: "failure" },
  startup_failure: { label: "Fallo al iniciar", tone: "failure" },
  cancelled: { label: "Cancelado", tone: "muted" },
  skipped: { label: "Omitido", tone: "muted" },
  stale: { label: "Obsoleto", tone: "muted" },
  neutral: { label: "Neutral", tone: "neutral" },
  action_required: { label: "Requiere acción", tone: "attention" },
};

const REVIEW: Record<ReviewDecision, StatusInfo> = {
  pending: { label: "Pendiente", tone: "attention" },
  approved: { label: "Aprobada", tone: "success" },
  changes_requested: { label: "Cambios solicitados", tone: "failure" },
};

export type StatusBadgeProps =
  | { kind: "issue"; status: IssueStatus; class?: string }
  | { kind: "workflow"; status: RunStatus; conclusion?: string | null; class?: string }
  | { kind: "review"; status: ReviewDecision; class?: string };

export function resolveStatus(props: StatusBadgeProps): StatusInfo {
  switch (props.kind) {
    case "issue":
      return ISSUE[props.status] ?? { label: "Desconocido", tone: "muted" };
    case "review":
      return REVIEW[props.status] ?? { label: "Desconocido", tone: "muted" };
    case "workflow":
      if (props.status === "completed") {
        return (props.conclusion && RUN_CONCLUSION[props.conclusion]) || { label: "Completado", tone: "neutral" };
      }
      return RUN[props.status] ?? { label: "Desconocido", tone: "muted" };
  }
}

/** Forma por tono: anillo, anillo discontinuo, rombo, círculo lleno, cruz y cuadrado. */
function ToneShape({ tone }: { tone: StatusTone }) {
  const common = { class: "ds-status__shape", viewBox: "0 0 10 10", "aria-hidden": "true" as const, focusable: "false" as const };
  switch (tone) {
    case "success":
      return (
        <svg {...common}>
          <circle cx="5" cy="5" r="4" fill="currentColor" />
        </svg>
      );
    case "progress":
      return (
        <svg {...common}>
          <circle cx="5" cy="5" r="3.5" fill="none" stroke="currentColor" stroke-width="1.5" stroke-dasharray="2.2 1.6" />
        </svg>
      );
    case "attention":
      return (
        <svg {...common}>
          <path d="M5 0.8 9.2 5 5 9.2 0.8 5Z" fill="none" stroke="currentColor" stroke-width="1.5" />
        </svg>
      );
    case "failure":
      return (
        <svg {...common}>
          <path d="M1.5 1.5 8.5 8.5M8.5 1.5 1.5 8.5" stroke="currentColor" stroke-width="2" />
        </svg>
      );
    case "muted":
      return (
        <svg {...common}>
          <rect x="1.5" y="1.5" width="7" height="7" fill="currentColor" />
        </svg>
      );
    default:
      return (
        <svg {...common}>
          <circle cx="5" cy="5" r="3.5" fill="none" stroke="currentColor" stroke-width="1.5" />
        </svg>
      );
  }
}

/** Badge de estado para issue, run de workflow y revisión. Texto siempre visible. */
export function StatusBadge(props: StatusBadgeProps) {
  const { label, tone } = resolveStatus(props);
  return (
    <span class={cx("ds-status", `ds-status--${tone}`, props.class)} data-tone={tone}>
      <ToneShape tone={tone} />
      <span>{label}</span>
    </span>
  );
}
