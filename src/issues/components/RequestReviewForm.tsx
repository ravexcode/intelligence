import { useState } from "preact/hooks";
import { createDraftStore, invalidFields, userMessage, type ApiError, type Issue, type Member, type RequestReviewBody } from "@/core";
import { Button, Select, Textarea, useToast } from "@/design-system";
import { useRequestReview } from "@/issues/api";
import { roleNeeded } from "@/issues/components/StateBlocks";

/** RequestReviewBody limit. */
const COMMENT_MAX = 4000;

interface ReviewRequestDraft {
  reviewerUserId: string;
  comment: string;
}
export const reviewRequestDrafts = createDraftStore<ReviewRequestDraft>("issues.review-request", { reviewerUserId: "", comment: "" });

/** Asks for a review of an open issue. The author can never be the reviewer. */
export function RequestReviewForm({ projectId, issue, members }: { projectId: string; issue: Issue; members: Member[] }) {
  const toast = useToast();
  const request = useRequestReview(projectId, issue.id);
  const draft = reviewRequestDrafts.get(issue.id);
  const [reviewerError, setReviewerError] = useState<string>();
  const [commentError, setCommentError] = useState<string>();
  const [formError, setFormError] = useState<string | null>(null);
  const reviewers = members.filter((m) => (m.role === "owner" || m.role === "reviewer") && m.id !== issue.createdByUserId);

  const update = (patch: Partial<ReviewRequestDraft>) =>
    reviewRequestDrafts.save(issue.id, { ...reviewRequestDrafts.peek(issue.id), ...patch });

  async function onSubmit(e: Event) {
    e.preventDefault();
    if (request.status === "pending") return;
    const d = reviewRequestDrafts.peek(issue.id);
    const body: RequestReviewBody = {};
    if (d.reviewerUserId) body.reviewerUserId = d.reviewerUserId;
    if (d.comment.trim()) body.comment = d.comment.trim();
    setReviewerError(undefined);
    setCommentError(undefined);
    setFormError(null);
    try {
      await request.mutate(body);
      reviewRequestDrafts.clear(issue.id);
      toast.show("Revisión pedida.");
    } catch (err) {
      const apiErr = err as ApiError;
      if (apiErr.code === "validation_failed") {
        const fields = invalidFields(apiErr);
        if (fields.includes("reviewerUserId")) {
          setReviewerError("Esa persona no puede revisar en este proyecto. Necesita acceso al proyecto con rol Reviewer.");
          document.getElementById("review-request-reviewer")?.focus();
          return;
        }
        if (fields.includes("comment")) {
          setCommentError("La API rechazó el comentario.");
          document.getElementById("review-request-comment")?.focus();
          return;
        }
      }
      setFormError(
        apiErr.code === "forbidden"
          ? `Tu rol no permite pedir revisiones en este proyecto. Necesitas rol ${roleNeeded("review:request")} o superior.`
          : apiErr.code === "conflict"
            ? "Ya hay una revisión pendiente o el issue cambió de estado. Actualiza la vista."
            : `${userMessage(apiErr.code)} Lo que escribiste se conserva.`,
      );
    }
  }

  return (
    <form class="iss-form" noValidate onSubmit={onSubmit} aria-labelledby="request-review-title">
      <h3 id="request-review-title">Pedir revisión</h3>
      {formError && (
        <p class="iss-alert" role="alert">
          {formError}
        </p>
      )}
      <Select
        id="review-request-reviewer"
        label="Quién revisa"
        hint="Opcional. Sin elegir, decide cualquier Reviewer u Owner distinto del autor."
        placeholder="Sin designar"
        options={reviewers.map((m) => ({ value: m.id, label: m.githubLogin }))}
        value={draft.reviewerUserId}
        error={reviewerError}
        onChange={(e) => update({ reviewerUserId: e.currentTarget.value })}
      />
      <Textarea
        id="review-request-comment"
        label="Comentario para la revisión"
        hint="Opcional."
        rows={3}
        maxLength={COMMENT_MAX}
        value={draft.comment}
        error={commentError}
        onInput={(e) => update({ comment: e.currentTarget.value })}
      />
      <div>
        <Button type="submit" variant="secondary" loading={request.status === "pending"}>
          Pedir revisión
        </Button>
      </div>
    </form>
  );
}
