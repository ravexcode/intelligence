import type { ComponentChildren, PartialInputHTMLAttributes, PartialSelectHTMLAttributes, TextareaHTMLAttributes } from "preact";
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

export type TextareaProps = FieldBaseProps & Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, "id" | "class" | "required">;

export function Textarea({ label, hint, error, required, id, class: className, rows = 4, ...rest }: TextareaProps) {
  return (
    <Field label={label} hint={hint} error={error} required={required} id={id} class={className}>
      {(control) => <textarea rows={rows} {...rest} {...control} class="ds-control ds-control--textarea" />}
    </Field>
  );
}

export interface SelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

export type SelectProps = FieldBaseProps &
  Omit<PartialSelectHTMLAttributes<HTMLSelectElement>, "role" | "id" | "class" | "required"> & {
    options: SelectOption[];
    /** Primera opción vacía, p. ej. "Elige un repositorio". */
    placeholder?: string;
  };

export function Select({ label, hint, error, required, id, class: className, options, placeholder, ...rest }: SelectProps) {
  return (
    <Field label={label} hint={hint} error={error} required={required} id={id} class={className}>
      {(control) => (
        <span class="ds-select">
          <select {...rest} {...control} class="ds-control ds-control--select">
            {placeholder !== undefined && <option value="">{placeholder}</option>}
            {options.map((o) => (
              <option key={o.value} value={o.value} disabled={o.disabled}>
                {o.label}
              </option>
            ))}
          </select>
          <span class="ds-select__chevron" aria-hidden="true" />
        </span>
      )}
    </Field>
  );
}

export type SearchInputProps = FieldBaseProps & Omit<PartialInputHTMLAttributes<HTMLInputElement>, "role" | "id" | "class" | "required" | "type" | "list">;

/** Buscador con etiqueta visible. Usa type="search" (Escape limpia en navegadores). */
export function SearchInput({ label, hint, error, required, id, class: className, ...rest }: SearchInputProps) {
  return (
    <Field label={label} hint={hint} error={error} required={required} id={id} class={className}>
      {(control) => (
        <span class="ds-search">
          <span class="ds-search__icon" aria-hidden="true" />
          <input type="search" autoComplete="off" {...rest} {...control} class="ds-control ds-control--search" />
        </span>
      )}
    </Field>
  );
}

type ToggleProps = Omit<FieldBaseProps, "label"> & {
  label: ComponentChildren;
} & Omit<PartialInputHTMLAttributes<HTMLInputElement>, "role" | "id" | "class" | "required" | "type" | "list">;

function useToggleIds(id: string | undefined, hint: unknown, error: unknown) {
  const autoId = useId();
  const controlId = id ?? `f${autoId}`;
  const hintId = hint ? `${controlId}-hint` : undefined;
  const errorId = error ? `${controlId}-error` : undefined;
  return { controlId, hintId, errorId };
}

function ToggleField({
  kind,
  label,
  hint,
  error,
  required,
  id,
  class: className,
  ...rest
}: ToggleProps & { kind: "checkbox" | "switch" }) {
  const { controlId, hintId, errorId } = useToggleIds(id, hint, error);
  return (
    <div class={cx("ds-field", "ds-field--toggle", error ? "ds-field--invalid" : null, className)}>
      <span class="ds-toggle">
        <input
          {...rest}
          id={controlId}
          type="checkbox"
          role={kind === "switch" ? "switch" : undefined}
          required={required}
          aria-invalid={error ? "true" : undefined}
          aria-describedby={describedBy(hintId, errorId)}
          class={kind === "switch" ? "ds-switch" : "ds-checkbox"}
        />
        <label for={controlId} class="ds-toggle__label">
          {label}
        </label>
      </span>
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

export type CheckboxProps = ToggleProps;
export type SwitchProps = ToggleProps;

export function Checkbox(props: CheckboxProps) {
  return <ToggleField {...props} kind="checkbox" />;
}

/** Interruptor accesible: checkbox nativo con role="switch". */
export function Switch(props: SwitchProps) {
  return <ToggleField {...props} kind="switch" />;
}
