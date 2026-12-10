import { useState } from "preact/hooks";
import { currentUser, invalidFields, useCan, userMessage, type ApiError, type Issue, type QueryResult, type Review } from "@/core";
import { Button, Checkbox, Textarea, useToast } from "@/design-system";
import { roleNeeded } from "@/shared/view";
import { COMMENT_MAX, commentDrafts, decisionBlock, isPassing, useDecideReview, type Checks } from "@/reviews/api";

interface Props {
  projectId: string;
  review: Review;
  issue: Issue;
  /** Null when the issue has no repo, so there is nothing to check. */
  checks: QueryResult<Checks> | null;
  reviewerLogin: string | null;
}

/** Last block of the merge gate, after the state it depends on. */
export function DecisionForm({ projectId, review, issue, checks, reviewerLogin }: Props) {
  const toast = useToast();
  const canDecide = useCan("review:decide");
  const decide = useDecideReview(projectId, review.id);
  const [acknowledged, setAcknowledged] = useState(false);
  const [sending, setSending] = useState<"approved" | "changes_requested" | null>(null);
  const [fieldError, setFieldError] = useState<string>();
  const [formError, setFormError] = useState<string | null>(null);
  const comment = commentDrafts.get(review.id);
  const pending = decide.status === "pending";

  const block = decisionBlock({ review, issue, userId: currentUser.value?.id ?? null, canDecide });
  if (block && block !== "decided") {
    const why = {
      role: `Decidir requiere rol ${roleNeeded("review:decide")} u Owner en este proyecto.`,
      author: "Creaste este issue, así que la decisión corresponde a otra persona.",
      designated: `La decisión corresponde a ${reviewerLogin ?? "la persona designada"}.`,
      not_in_review: "El issue ya no está en revisión.",
    }[block];
    return <p>{why}</p>;
  }
  if (block) return null;

  // Approving needs the checks on screen; asking for changes does not.
  const checksReady = !checks || (checks.status === "success" && !!checks.data);
  const failing = checks?.data ? checks.data.items.filter((c) => !isPassing(c)).length : 0;
  const approveHint = !checksReady
    ? checks?.status === "error"
      ? "No se puede aprobar sin ver los checks. Reintenta su carga."
      : "Cargando checks…"
    : null;

  async function send(decision: "approved" | "changes_requested") {
    if (pending) return;
    setFieldError(undefined);
    setFormError(null);
    setSending(decision);
    const text = commentDrafts.peek(review.id).trim();
    try {
      await decide.mutate(text ? { decision, comment: text } : { decision });
      commentDrafts.clear(review.id);
      toast.show(decision === "approved" ? "Revisión aprobada." : "Cambios solicitados.");
    } catch (err) {
      const apiErr = err as ApiError;
      setSending(null);
      if (apiErr.code === "validation_failed" && invalidFields(apiErr).includes("comment")) {
        setFieldError("La API rechazó el comentario.");
        document.getElementById("review-comment")?.focus();
        return;
      }
      setFormError(
        apiErr.code === "forbidden"
          ? "La API no te permite decidir esta revisión. Puede estar asignada a otra persona o tu rol en el proyecto es otro."
          : apiErr.code === "conflict"
            ? "Esta revisión ya se decidió o el issue salió de revisión. Actualiza la vista."
            : `${userMessage(apiErr.code)} Tu comentario se conserva.`,
      );
    }
  }

  return (
    <form class="vw-form" noValidate onSubmit={(e) => e.preventDefault()} aria-label="Decisión">
      {formError && (
        <p class="vw-alert" role="alert">
          {formError}
        </p>
      )}
      <Textarea
        id="review-comment"
        label="Comentario"
        hint={review.comment ? "Opcional. Sustituye al comentario de la solicitud." : "Opcional."}
        maxLength={COMMENT_MAX}
        value={comment}
        error={fieldError}
        onInput={(e) => commentDrafts.save(review.id, e.currentTarget.value)}
      />
      {failing > 0 && (
        <Checkbox
          label={`Apruebo aunque ${failing === 1 ? "1 check no esté" : `${failing} checks no estén`} en verde`}
          checked={acknowledged}
          onChange={(e) => setAcknowledged(e.currentTarget.checked)}
        />
      )}
      <div class="vw-row">
        <Button
          variant="primary"
          onClick={() => void send("approved")}
          loading={pending && sending === "approved"}
          disabled={pending || !checksReady || (failing > 0 && !acknowledged)}
          aria-describedby="decision-hint"
        >
          Aprobar
        </Button>
        <Button
          variant="secondary"
          onClick={() => void send("changes_requested")}
          loading={pending && sending === "changes_requested"}
          disabled={pending}
          aria-describedby="decision-hint"
        >
          Rechazar y pedir cambios
        </Button>
      </div>
      <p id="decision-hint" class="vw-hint">
        {approveHint ?? "La decisión es definitiva. Rechazar devuelve el issue a abierto."}
      </p>
    </form>
  );
}
