import type { Signal } from "@preact/signals";
import { useEffect, useRef, useState } from "preact/hooks";
import { ApiError, isApiError, userMessage } from "@/core";
import { apiFieldErrors, type FieldErrors } from "@/onboarding/validation";

export interface FormFailure {
  message: string;
  requestId: string | null;
  code: ApiError["code"];
}

export interface StepFormOptions<F extends string, D> {
  draft: Signal<D>;
  validate: (d: D) => FieldErrors<F>;
  /** Spanish message per field, also used for `validation_failed` details. */
  messages: Record<F, string>;
  /** Form-specific handling of API errors (e.g. conflict -> slug). Return null to use the default. */
  mapError?: (err: ApiError) => { fields?: FieldErrors<F>; message?: string } | null;
  submit: (d: D) => Promise<unknown>;
}

/** Moves focus to the first invalid control of a form. */
export function focusFirstInvalid(form: HTMLFormElement | null): void {
  form?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
}

/**
 * Form state for one onboarding step:
 * - validates on submit and, after the first submit, on blur (not on every key);
 * - keeps the draft in a module signal, so nothing typed is lost on error;
 * - maps API errors to fields, the rest to a form-level failure;
 * - moves focus to the first invalid field.
 */
export function useStepForm<F extends string, D>(opts: StepFormOptions<F, D>) {
  const optsRef = useRef(opts);
  optsRef.current = opts;
  const formRef = useRef<HTMLFormElement>(null);
  const [errors, setErrors] = useState<FieldErrors<F>>({});
  const [failure, setFailure] = useState<FormFailure | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [focusTick, setFocusTick] = useState(0);

  useEffect(() => {
    if (focusTick > 0) focusFirstInvalid(formRef.current);
  }, [focusTick]);

  const update = (patch: Partial<D>) => {
    opts.draft.value = { ...opts.draft.peek(), ...patch };
  };

  const onBlur = () => {
    if (submitted) setErrors(optsRef.current.validate(opts.draft.peek()));
  };

  const onSubmit = async (e: Event) => {
    e.preventDefault();
    if (submitting) return;
    const { draft, validate, messages, mapError, submit } = optsRef.current;
    setSubmitted(true);
    setFailure(null);
    const local = validate(draft.peek());
    setErrors(local);
    if (Object.keys(local).length > 0) {
      setFocusTick((t) => t + 1);
      return;
    }
    setSubmitting(true);
    try {
      await submit(draft.peek());
    } catch (err) {
      const apiErr = isApiError(err) ? err : new ApiError({ status: 0, code: "internal_error" });
      const custom = mapError?.(apiErr);
      if (custom) {
        setErrors(custom.fields ?? {});
        if (custom.message) setFailure({ message: custom.message, requestId: apiErr.requestId, code: apiErr.code });
      } else {
        const { fields, unmapped } = apiFieldErrors(apiErr, messages);
        setErrors(fields);
        if (unmapped) setFailure({ message: userMessage(apiErr.code), requestId: apiErr.requestId, code: apiErr.code });
      }
      setFocusTick((t) => t + 1);
    } finally {
      setSubmitting(false);
    }
  };

  return { formRef, errors, failure, submitting, update, onBlur, onSubmit };
}
