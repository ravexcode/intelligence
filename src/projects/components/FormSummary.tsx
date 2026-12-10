import type { Ref } from "preact";
import { userMessage, type ApiError } from "@/core";

export type FieldErrors<K extends string> = Partial<Record<K, string>>;

export interface FormSummaryProps<K extends string> {
  errors: FieldErrors<K>;
  labels: Record<K, string>;
  /** Error that does not map to a field (403, 401, conflict, network...). */
  apiError: ApiError | null;
  /** Extra text for a 403, e.g. the role needed. */
  forbiddenHint?: string;
  fieldId: (field: K) => string;
  summaryRef?: Ref<HTMLDivElement>;
}

/** Message for a send error that does not belong to one field. */
export function sendErrorMessage(err: ApiError, forbiddenHint?: string): string {
  if (err.code === "forbidden") return `${userMessage(err.code)}${forbiddenHint ? ` ${forbiddenHint}` : ""}`;
  if (err.code === "unauthenticated") return `${userMessage(err.code)} Lo que escribiste se conserva.`;
  return userMessage(err.code);
}

/** Error summary announced with role="alert", with links to each invalid field. */
export function FormSummary<K extends string>({ errors, labels, apiError, forbiddenHint, fieldId, summaryRef }: FormSummaryProps<K>) {
  const fields = (Object.keys(errors) as K[]).filter((k) => errors[k]);
  if (fields.length === 0 && !apiError) return null;
  return (
    <div class="pj-form-summary" role="alert" tabIndex={-1} ref={summaryRef}>
      {apiError && (
        <p>
          {sendErrorMessage(apiError, forbiddenHint)}
          {apiError.requestId && (
            <>
              {" "}
              Referencia: <code class="ds-mono">{apiError.requestId}</code>
            </>
          )}
        </p>
      )}
      {fields.length > 0 && (
        <>
          <p>Revisa estos campos:</p>
          <ul>
            {fields.map((k) => (
              <li key={k}>
                <a href={`#${fieldId(k)}`}>
                  {labels[k]}: {errors[k]}
                </a>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

/** Moves focus to the first invalid field in `order`, or to the summary. */
export function focusFirst<K extends string>(errors: FieldErrors<K>, order: K[], fieldId: (k: K) => string, fallback?: HTMLElement | null) {
  queueMicrotask(() => {
    const first = order.find((k) => errors[k]);
    const el = first ? document.getElementById(fieldId(first)) : null;
    (el ?? fallback)?.focus();
  });
}
