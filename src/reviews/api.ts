import {
  activeOrgId,
  apiRequest,
  ApiError,
  createDraftStore,
  invalidate,
  useMutation,
  usePaginated,
  useQuery,
  type DecideReviewBody,
  type Issue,
  type Page,
  type Review,
  type Workflow,
  type WorkflowRun,
} from "@/core";
import { applyReviewChange, issueKeys } from "@/issues/api";
import { cursorAt } from "@/shared";

/**
 * Reviews data layer. Contract: ../backend/src/reviews/{router,schemas,service}.ts.
 * Reviews are listed per issue; there is no project-wide list, no endpoint for
 * one review and no diff. A pending review keeps its issue in `in_review`, and
 * an approved one too until someone marks the issue as ready.
 */

const enc = encodeURIComponent;
const projectPath = (orgId: string, projectId: string) => `/orgs/${enc(orgId)}/projects/${enc(projectId)}`;

/** Issues per queue page. Each one costs an extra request for its latest review. */
export const QUEUE_PAGE_SIZE = 20;
/** Issues in review searched when the URL does not say which issue a review belongs to. */
export const REVIEW_SEARCH_LIMIT = 25;
/** Workflows of the repo whose latest run is shown as a check. */
export const CHECKS_LIMIT = 10;

export interface QueueItem {
  /** Issue id (keyset of the queue). */
  id: string;
  issue: Issue;
  /** Latest review of the issue. */
  review: Review | null;
}

function fetchReviews(orgId: string, projectId: string, issueId: string, query: { limit: number; cursor?: string }, signal: AbortSignal) {
  return apiRequest<Page<Review>>("GET", `${projectPath(orgId, projectId)}/issues/${enc(issueId)}/reviews`, { query, signal });
}

function fetchInReview(orgId: string, projectId: string, limit: number, cursor: string | null, signal: AbortSignal) {
  return apiRequest<Page<Issue>>("GET", `${projectPath(orgId, projectId)}/issues`, { query: { status: "in_review", limit, cursor }, signal });
}

/** Issues in review with their latest review. Its key lives under the issue lists, so any issue change refreshes it. */
export function useReviewQueue(projectId: string) {
  const orgId = activeOrgId.value;
  return usePaginated<QueueItem>(orgId ? `${issueKeys.lists(orgId, projectId)}:review-queue` : null, async (cursor, signal) => {
    const page = await fetchInReview(orgId ?? "", projectId, QUEUE_PAGE_SIZE, cursor, signal);
    const latest = await Promise.all(page.items.map((i) => fetchReviews(orgId ?? "", projectId, i.id, { limit: 1 }, signal)));
    return {
      items: page.items.map((issue, n) => ({ id: issue.id, issue, review: latest[n]?.items[0] ?? null })),
      nextCursor: page.nextCursor,
    };
  });
}

const notFound = () => new ApiError({ status: 404, code: "not_found" });

async function findReview(orgId: string, projectId: string, reviewId: string, issueId: string | null, signal: AbortSignal): Promise<Review> {
  const cursor = cursorAt(reviewId);
  if (!cursor) throw notFound();
  const ids = issueId ? [issueId] : (await fetchInReview(orgId, projectId, REVIEW_SEARCH_LIMIT, null, signal)).items.map((i) => i.id);
  const pages = await Promise.all(ids.map((id) => fetchReviews(orgId, projectId, id, { limit: 1, cursor }, signal)));
  const review = pages.map((p) => p.items[0]).find((r) => r?.id === reviewId);
  if (!review) throw notFound();
  return review;
}

/** One review. With `issueId` it takes one request; without it, the most recent issues in review are searched. */
export function useReview(projectId: string, reviewId: string, issueId: string | null) {
  const orgId = activeOrgId.value;
  // Under the issue-reviews prefix: applyReviewChange refreshes it when the issue is known.
  const key = orgId ? `${issueKeys.reviews(orgId, projectId, issueId ?? "unknown")}:${reviewId}` : null;
  return useQuery<Review>(key, (signal) => findReview(orgId ?? "", projectId, reviewId, issueId, signal));
}

export interface Check {
  workflow: Workflow;
  run: WorkflowRun | null;
}

export interface Checks {
  items: Check[];
  /** The repo has more workflows than the ones shown. */
  hasMore: boolean;
}

/**
 * Latest run of each workflow of the issue's repo. The API does not link runs
 * to an issue or commit, so this is the state of the repo, not of a change.
 */
export function useRepoChecks(projectId: string, repoId: string | null) {
  const orgId = activeOrgId.value;
  return useQuery<Checks>(orgId && repoId ? `org:${orgId}:project:${projectId}:workflows:checks:${repoId}` : null, async (signal) => {
    const base = projectPath(orgId ?? "", projectId);
    const page = await apiRequest<Page<Workflow>>("GET", `${base}/workflows`, { query: { repoId: repoId ?? undefined, limit: CHECKS_LIMIT }, signal });
    const runs = await Promise.all(
      page.items.map((w) => apiRequest<Page<WorkflowRun>>("GET", `${base}/workflows/${enc(w.id)}/runs`, { query: { limit: 1 }, signal })),
    );
    return { items: page.items.map((workflow, n) => ({ workflow, run: runs[n]?.items[0] ?? null })), hasMore: page.nextCursor !== null };
  });
}

export const isPassing = (c: Check): boolean => c.run?.status === "completed" && c.run.conclusion === "success";

/** POST .../reviews/:id/decision. A decision is final: the API rejects a second one. */
export function useDecideReview(projectId: string, reviewId: string) {
  const orgId = activeOrgId.value;
  return useMutation<DecideReviewBody, Review>(
    (body, ctx) =>
      apiRequest<Review>("POST", `${projectPath(orgId ?? "", projectId)}/reviews/${enc(reviewId)}/decision`, {
        body,
        idempotencyKey: ctx.idempotencyKey,
      }),
    {
      onSuccess: (review) => {
        if (!orgId) return;
        applyReviewChange(orgId, review);
        // Opened without ?issue=, the review is cached under this key instead.
        invalidate(issueKeys.reviews(orgId, projectId, "unknown"));
      },
    },
  );
}

/** Max length of a review comment (DecideReviewBody). */
export const COMMENT_MAX = 4000;

/** Decision comments by review id. Survive an expired session. */
export const commentDrafts = createDraftStore<string>("reviews.comment", "");

/** Why this person cannot decide, or null when they can. Mirrors decideReview in the backend service. */
export function decisionBlock(input: {
  review: Review;
  issue: Issue;
  userId: string | null;
  canDecide: boolean;
}): "decided" | "role" | "author" | "designated" | "not_in_review" | null {
  const { review, issue, userId, canDecide } = input;
  if (review.decision !== "pending") return "decided";
  if (!canDecide) return "role";
  if (issue.createdByUserId === userId) return "author";
  if (review.reviewerUserId && review.reviewerUserId !== userId) return "designated";
  if (issue.status !== "in_review") return "not_in_review";
  return null;
}

export const reviewHref = (projectId: string, review: Pick<Review, "id" | "issueId">) =>
  `/projects/${enc(projectId)}/reviews/${enc(review.id)}?issue=${enc(review.issueId)}`;
