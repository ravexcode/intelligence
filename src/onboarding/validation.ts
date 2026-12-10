import { invalidFields, type ApiError, type ConnectRepoBody, type CreateOrgBody, type CreateProjectBody } from "@/core";

/**
 * Client checks mirroring the backend zod schemas. The API still validates;
 * these only report problems earlier and in Spanish.
 * - organizations/schemas.ts CreateOrgBody: name trim 1..120, slug 3..48 /^[a-z0-9]+(-[a-z0-9]+)*$/
 * - projects/schemas.ts CreateProjectBody: name trim 1..120, description max 2000
 * - repos/schemas.ts ConnectRepoBody: owner 1..39 /^[A-Za-z0-9-]+$/, name 1..100 /^[A-Za-z0-9._-]+$/, installationId int > 0
 */

export type FieldErrors<F extends string> = Partial<Record<F, string>>;

export const SLUG_RE = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const OWNER_RE = /^[A-Za-z0-9-]+$/;
const REPO_NAME_RE = /^[A-Za-z0-9._-]+$/;

// ---------------------------------------------------------------- org

export type OrgField = "name" | "slug";
export interface OrgDraft {
  name: string;
  slug: string;
}

export const ORG_MESSAGES: Record<OrgField, string> = {
  name: "Escribe un nombre de 1 a 120 caracteres.",
  slug: "Usa de 3 a 48 caracteres: minúsculas, números y guiones simples, sin guion al inicio ni al final.",
};

/** Suggests a slug from the organization name. */
export function slugify(name: string): string {
  return name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48)
    .replace(/-+$/g, "");
}

export function validateOrg(d: OrgDraft): FieldErrors<OrgField> {
  const e: FieldErrors<OrgField> = {};
  const name = d.name.trim();
  if (name.length < 1 || name.length > 120) e.name = ORG_MESSAGES.name;
  const slug = d.slug.trim();
  if (slug.length < 3 || slug.length > 48 || !SLUG_RE.test(slug)) e.slug = ORG_MESSAGES.slug;
  return e;
}

export function toOrgBody(d: OrgDraft): CreateOrgBody {
  return { name: d.name.trim(), slug: d.slug.trim() };
}

// ---------------------------------------------------------------- project

export type ProjectField = "name" | "description";
export interface ProjectDraft {
  name: string;
  description: string;
}

export const PROJECT_MESSAGES: Record<ProjectField, string> = {
  name: "Escribe un nombre de 1 a 120 caracteres.",
  description: "La descripción admite hasta 2000 caracteres.",
};

export function validateProject(d: ProjectDraft): FieldErrors<ProjectField> {
  const e: FieldErrors<ProjectField> = {};
  const name = d.name.trim();
  if (name.length < 1 || name.length > 120) e.name = PROJECT_MESSAGES.name;
  if (d.description.length > 2000) e.description = PROJECT_MESSAGES.description;
  return e;
}

export function toProjectBody(d: ProjectDraft): CreateProjectBody {
  return { name: d.name.trim(), description: d.description };
}

// ---------------------------------------------------------------- repo

export type RepoField = "owner" | "name" | "installationId";
export interface RepoDraft {
  owner: string;
  name: string;
  /** Kept as typed text; converted on submit. */
  installationId: string;
}

export const REPO_MESSAGES: Record<RepoField, string> = {
  owner: "Escribe el usuario u organización de GitHub: de 1 a 39 caracteres, letras, números y guiones.",
  name: "Escribe el nombre del repositorio: de 1 a 100 caracteres, letras, números, puntos, guiones y guiones bajos.",
  installationId: "Escribe el número de instalación: solo dígitos, mayor que cero.",
};

export function validateRepo(d: RepoDraft): FieldErrors<RepoField> {
  const e: FieldErrors<RepoField> = {};
  const owner = d.owner.trim();
  if (owner.length < 1 || owner.length > 39 || !OWNER_RE.test(owner)) e.owner = REPO_MESSAGES.owner;
  const name = d.name.trim();
  if (name.length < 1 || name.length > 100 || !REPO_NAME_RE.test(name)) e.name = REPO_MESSAGES.name;
  const raw = d.installationId.trim();
  const n = Number(raw);
  if (!/^\d+$/.test(raw) || !Number.isSafeInteger(n) || n <= 0) e.installationId = REPO_MESSAGES.installationId;
  return e;
}

export function toRepoBody(d: RepoDraft): ConnectRepoBody {
  return { owner: d.owner.trim(), name: d.name.trim(), installationId: Number(d.installationId.trim()) };
}

// ---------------------------------------------------------------- api errors

/**
 * Maps a `validation_failed` error to the form's fields using the form's own
 * Spanish messages. `unmapped` is true when some rejected path is not a field
 * of this form (it goes to the summary).
 */
export function apiFieldErrors<F extends string>(
  err: ApiError,
  messages: Record<F, string>,
): { fields: FieldErrors<F>; unmapped: boolean } {
  const fields: FieldErrors<F> = {};
  let unmapped = false;
  if (err.code !== "validation_failed") return { fields, unmapped: true };
  for (const path of invalidFields(err)) {
    if (path in messages) fields[path as F] = messages[path as F];
    else unmapped = true;
  }
  if (Object.keys(fields).length === 0) unmapped = true;
  return { fields, unmapped };
}
