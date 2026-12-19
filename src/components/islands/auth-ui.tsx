import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { CircleCheck, CircleX, Eye, EyeOff, LoaderCircle } from 'lucide-preact';
import type { AppI18n } from '../../i18n/app';

type T = AppI18n['t'];

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function emailError(email: string, t: T): string | undefined {
  if (!email.trim()) return t('Enter your email address.');
  if (!EMAIL_RE.test(email.trim())) return t('That email address doesn’t look right.');
  return undefined;
}

/** Same rule as the backend: at least 8 characters. */
export function newPasswordError(password: string, t: T): string | undefined {
  if (!password) return t('Choose a password.');
  if (password.length < 8) return t('Use at least 8 characters.');
  return undefined;
}

export function AuthHead({ title, children }: { title: string; children?: ComponentChildren }) {
  return (
    <header class="af-head">
      <h1 class="af-title">{title}</h1>
      {children && <p class="af-sub">{children}</p>}
    </header>
  );
}

export function AuthAlert({ tone, children }: { tone: 'error' | 'ok'; children: ComponentChildren }) {
  return (
    <div class={`af-alert ${tone}`} role={tone === 'error' ? 'alert' : 'status'}>
      {tone === 'error' ? <CircleX size={16} /> : <CircleCheck size={16} />}
      <span>{children}</span>
    </div>
  );
}

interface FieldProps {
  id: string;
  label: string;
  value: string;
  error?: string | undefined;
  onValue: (value: string) => void;
}

/**
 * The inputs are uncontrolled so hydration never erases what someone typed (or
 * the browser filled in) before the script loaded; this reads that text once.
 */
function useTypedValue(onValue: (value: string) => void) {
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (input.current?.value) onValue(input.current.value);
  }, []);
  return input;
}

function FieldError({ id, error }: { id: string; error?: string | undefined }) {
  return error ? (
    <p class="af-field-msg" id={`${id}-error`}>
      <CircleX size={14} /> {error}
    </p>
  ) : null;
}

export function EmailField({ id, label, error, onValue }: Omit<FieldProps, 'value'>) {
  const input = useTypedValue(onValue);
  return (
    <div class="field">
      <label class="label" for={id}>
        {label}
      </label>
      <input
        ref={input}
        id={id}
        name="email"
        class="input"
        type="email"
        autocomplete="username"
        required
        aria-invalid={error ? 'true' : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
        onInput={(event) => onValue(event.currentTarget.value)}
      />
      <FieldError id={id} error={error} />
    </div>
  );
}

export function PasswordField({
  id,
  label,
  value,
  error,
  onValue,
  isNew = false,
  t,
}: FieldProps & { isNew?: boolean; t: T }) {
  const [visible, setVisible] = useState(false);
  const input = useTypedValue(onValue);
  return (
    <div class="field">
      <label class="label" for={id}>
        {label}
      </label>
      {isNew && !error && (
        <p id={`${id}-hint`} class={`af-hint${value.length >= 8 ? ' ok' : ''}`}>
          {t('At least 8 characters.')}
        </p>
      )}
      <div class="af-pw">
        <input
          ref={input}
          id={id}
          name="password"
          class="input"
          type={(visible ? 'text' : 'password') as 'text'}
          autocomplete={isNew ? 'new-password' : 'current-password'}
          required
          aria-invalid={error ? 'true' : undefined}
          aria-describedby={error ? `${id}-error` : isNew ? `${id}-hint` : undefined}
          onInput={(event) => onValue(event.currentTarget.value)}
        />
        <button
          type="button"
          class="af-eye"
          aria-label={visible ? t('Hide password') : t('Show password')}
          onClick={() => setVisible(!visible)}
        >
          {visible ? <EyeOff size={17} /> : <Eye size={17} />}
        </button>
      </div>
      <FieldError id={id} error={error} />
    </div>
  );
}

export function SubmitButton({ busy, children }: { busy: boolean; children: ComponentChildren }) {
  // Without the script the browser would send the form itself, so wait for it.
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  return (
    <button class="btn btn-accent af-submit" type="submit" disabled={busy || !ready}>
      {busy && <LoaderCircle size={16} class="af-spin" />}
      {children}
    </button>
  );
}
