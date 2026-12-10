import { ErrorBlock } from "@/design-system";
import type { FieldErrors } from "@/onboarding/validation";
import type { FormFailure } from "@/onboarding/useStepForm";

interface FormSummaryProps<F extends string> {
  errors: FieldErrors<F>;
  /** Visible label of each field, to name it in the summary. */
  labels: Record<F, string>;
  /** Control id of each field, for the summary links. */
  ids: Record<F, string>;
  failure: FormFailure | null;
  failureTitle: string;
}

/** Error summary of a form: invalid fields (linked) and the form-level API failure. */
export function FormSummary<F extends string>({ errors, labels, ids, failure, failureTitle }: FormSummaryProps<F>) {
  const invalid = (Object.keys(errors) as F[]).filter((f) => errors[f]);
  return (
    <>
      {invalid.length > 0 && (
        <div class="onb-summary" role="alert">
          <p>{invalid.length === 1 ? "Revisa el campo marcado:" : `Revisa los ${invalid.length} campos marcados:`}</p>
          <ul>
            {invalid.map((f) => (
              <li key={f}>
                <a href={`#${ids[f]}`}>{labels[f]}</a>
              </li>
            ))}
          </ul>
        </div>
      )}
      {failure && (
        <ErrorBlock headingLevel={3} title={failureTitle} message={failure.message} requestId={failure.requestId} />
      )}
    </>
  );
}
