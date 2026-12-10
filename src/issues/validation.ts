import { invalidFields, type ApiError, type CreateIssueBody } from "@/core";
import type { IssueDraft } from "@/issues/store";

/** Mirrors ../backend/src/issues/schemas.ts CreateIssueBody. */
export const TITLE_MAX = 256;
export const BODY_MAX = 65536;

export type IssueField = keyof IssueDraft;
export type FieldErrors = Partial<Record<IssueField, string>>;

export const FIELD_ORDER: IssueField[] = ["title", "body", "repoId", "assigneeUserId"];

export const FIELD_LABELS: Record<IssueField, string> = {
  title: "Título",
  body: "Descripción",
  repoId: "Repositorio",
  assigneeUserId: "Responsable",
};

/** Client-side check, same limits as the API. */
export function validateDraft(d: IssueDraft): FieldErrors {
  const errors: FieldErrors = {};
  const title = d.title.trim();
  if (!title) errors.title = "Escribe un título.";
  else if (title.length > TITLE_MAX) errors.title = `El título admite hasta ${TITLE_MAX} caracteres.`;
  if (d.body.length > BODY_MAX) errors.body = "La descripción admite hasta 65 536 caracteres.";
  return errors;
}

/** Request body: trimmed title, optional fields only when chosen. */
export function toCreateBody(d: IssueDraft): CreateIssueBody {
  const body: CreateIssueBody = { title: d.title.trim() };
  if (d.body) body.body = d.body;
  if (d.repoId) body.repoId = d.repoId;
  if (d.assigneeUserId) body.assigneeUserId = d.assigneeUserId;
  return body;
}

const API_FIELD_MESSAGES: Record<IssueField, string> = {
  title: `El título debe tener entre 1 y ${TITLE_MAX} caracteres.`,
  body: "La descripción es demasiado larga.",
  repoId: "Elige un repositorio conectado a este proyecto.",
  assigneeUserId: "El responsable debe ser miembro de la organización.",
};

/**
 * Maps a `validation_failed` error to form fields. Paths that do not belong to
 * a field (e.g. header.idempotency-key) come back in `unmapped`.
 */
export function mapApiErrors(err: ApiError): { fields: FieldErrors; unmapped: string[] } {
  const fields: FieldErrors = {};
  const unmapped: string[] = [];
  for (const f of invalidFields(err)) {
    if ((FIELD_ORDER as string[]).includes(f)) fields[f as IssueField] = API_FIELD_MESSAGES[f as IssueField];
    else unmapped.push(f);
  }
  return { fields, unmapped };
}
