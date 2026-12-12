import type { ComponentChildren, PartialInputHTMLAttributes } from "preact";
import { useId } from "preact/hooks";
import { cx } from "@/design-system/cx";

/** Atributos que el Field entrega al control para enlazar etiqueta, ayuda y error. */
export interface FieldControlProps {
  id: string;
  "aria-describedby"?: string;
  "aria-invalid"?: "true";
  required?: boolean;
}

export interface FieldProps {
  label: ComponentChildren;
  /** Texto de ayuda visible bajo el control. */
  hint?: ComponentChildren;
  /** Mensaje de error. Marca el control con aria-invalid y lo enlaza por aria-describedby. */
  error?: ComponentChildren;
  required?: boolean;
  id?: string;
  class?: string;
  children: (control: FieldControlProps) => ComponentChildren;
}

function describedBy(...ids: Array<string | false | undefined | null>): string | undefined {
  const joined = ids.filter(Boolean).join(" ");
  return joined || undefined;
}

/** Envoltorio de campo: etiqueta visible, ayuda y error enlazados al control. */
export function Field({ label, hint, error, required, id, class: className, children }: FieldProps) {
  const autoId = useId();
  const controlId = id ?? `f${autoId}`;
  const hintId = hint ? `${controlId}-hint` : undefined;
  const errorId = error ? `${controlId}-error` : undefined;
  return (
    <div class={cx("ds-field", error ? "ds-field--invalid" : null, className)}>
      <label class="ds-field__label" for={controlId}>
        {label}
        {required && (
          <span class="ds-field__required">
            <span aria-hidden="true"> *</span>
            <span class="ds-visually-hidden"> (obligatorio)</span>
          </span>
        )}
      </label>
      {children({
        id: controlId,
        "aria-describedby": describedBy(hintId, errorId),
        "aria-invalid": error ? "true" : undefined,
        required,
      })}
      {hint && (
        <p class="ds-field__hint" id={hintId}>
          {hint}
        </p>
      )}
      {error && (
        <p class="ds-field__error" id={errorId}>
          <span aria-hidden="true" class="ds-field__error-icon" />
          {error}
        </p>
      )}
    </div>
  );
}

interface FieldBaseProps {
  label: ComponentChildren;
  hint?: ComponentChildren;
  error?: ComponentChildren;
  required?: boolean;
  id?: string;
  /** Clase del contenedor del campo. */
  class?: string;
}

export type InputType = "text" | "email" | "url" | "tel" | "password" | "number" | "date" | "datetime-local" | "time";

export type InputProps = FieldBaseProps &
  Omit<PartialInputHTMLAttributes<HTMLInputElement>, "role" | "id" | "class" | "required" | "type" | "list"> & {
    type?: InputType;
  };

export function Input({ label, hint, error, required, id, class: className, type = "text", ...rest }: InputProps) {
  return (
    <Field label={label} hint={hint} error={error} required={required} id={id} class={className}>
      {(control) => <input {...rest} {...control} type={type as "text"} class="ds-control" />}
    </Field>
  );
}
