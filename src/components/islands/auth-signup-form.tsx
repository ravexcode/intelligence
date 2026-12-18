import { useMemo, useState } from 'preact/hooks';
import {
  User,
  Mail,
  Lock,
  Eye,
  EyeOff,
  ArrowRight,
  Check,
  CircleX,
  LoaderCircle,
  MailCheck,
  Info,
} from 'lucide-preact';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

function scorePassword(pw: string) {
  if (!pw) return 0;
  const variety = [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter((re) => re.test(pw)).length;
  let score = 0;
  if (pw.length >= 8) score++;
  if (pw.length >= 12) score++;
  if (variety >= 2) score++;
  if (variety >= 3) score++;
  if (variety >= 4 && pw.length >= 10) score++;
  if (/^(password|12345678|qwerty)/i.test(pw)) score = Math.min(score, 1);
  return Math.min(score, 4);
}

const LEVELS = ['Add a password', 'Weak', 'Fair', 'Good', 'Strong'];

function GithubMark() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M12 .5C5.7.5.5 5.7.5 12c0 5.1 3.3 9.4 7.9 10.9.6.1.8-.3.8-.6v-2c-3.2.7-3.9-1.4-3.9-1.4-.5-1.3-1.3-1.7-1.3-1.7-1-.7.1-.7.1-.7 1.1.1 1.7 1.2 1.7 1.2 1 1.8 2.7 1.3 3.4 1 .1-.8.4-1.3.7-1.6-2.6-.3-5.3-1.3-5.3-5.8 0-1.3.5-2.3 1.2-3.1-.1-.3-.5-1.5.1-3.1 0 0 1-.3 3.3 1.2a11.5 11.5 0 0 1 6 0C17.3 4.7 18.3 5 18.3 5c.6 1.6.2 2.8.1 3.1.8.8 1.2 1.8 1.2 3.1 0 4.5-2.7 5.5-5.3 5.8.4.4.8 1.1.8 2.2v3.3c0 .3.2.7.8.6 4.6-1.5 7.9-5.8 7.9-10.9C23.5 5.7 18.3.5 12 .5Z" />
    </svg>
  );
}

function GoogleMark() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47a5.53 5.53 0 0 1-2.4 3.63v3h3.86c2.26-2.09 3.56-5.17 3.56-8.87Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09A11.99 11.99 0 0 0 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.27 14.29a7.2 7.2 0 0 1 0-4.58V6.62H1.29a12 12 0 0 0 0 10.76l3.98-3.09Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.7 0 3.99 2.47 1.29 6.62l3.98 3.09C6.22 6.86 8.87 4.75 12 4.75Z"
      />
    </svg>
  );
}

type Errors = { name?: string; email?: string; password?: string; terms?: string };

export default function AuthSignupForm() {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [terms, setTerms] = useState(false);
  const [errors, setErrors] = useState<Errors>({});
  const [providerNote, setProviderNote] = useState('');
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);

  const score = useMemo(() => scorePassword(password), [password]);
  const rules = [
    { label: '8+ characters', ok: password.length >= 8 },
    { label: 'Upper & lowercase', ok: /[a-z]/.test(password) && /[A-Z]/.test(password) },
    { label: 'A number', ok: /\d/.test(password) },
    { label: 'A symbol', ok: /[^A-Za-z0-9]/.test(password) },
  ];

  async function submit() {
    const next: Errors = {};
    if (!name.trim()) next.name = 'Tell us your name.';
    else if (name.trim().length < 2) next.name = 'That name looks a little short.';
    if (!email.trim()) next.email = 'Enter your email address.';
    else if (!EMAIL_RE.test(email.trim())) next.email = 'That email address doesn’t look right.';
    if (!password) next.password = 'Choose a password.';
    else if (password.length < 8) next.password = 'Use at least 8 characters.';
    else if (score < 2) next.password = 'Mix in more variety to strengthen it.';
    if (!terms) next.terms = 'Accept the terms to create your account.';

    setErrors(next);
    if (Object.keys(next).length > 0) return;

    setProviderNote('');
    setLoading(true);
    await wait(950);
    setLoading(false);
    setDone(true);
  }

  if (done) {
    return (
      <div class="af">
        <div class="af-success">
          <span class="af-success-ico">
            <MailCheck size={28} />
          </span>
          <h3>Check your inbox</h3>
          <p>
            We sent a verification link to <strong>{email.trim()}</strong>. Confirm it to activate your
            workspace.
          </p>
          <a href="/auth/verify" class="btn btn-accent">
            Enter verification code <ArrowRight size={15} />
          </a>
          <a href="/auth/signin" class="af-forgot">
            Back to sign in
          </a>
        </div>
      </div>
    );
  }

  return (
    <div class="af">
      <header class="af-head">
        <h2 class="af-title">Create your account</h2>
        <p class="af-sub">
          Start building agentic workflows in minutes. Already have an account?{' '}
          <a class="af-link" href="/auth/signin">
            Sign in
          </a>
          .
        </p>
      </header>

      <div class="af-social">
        <button
          type="button"
          class="af-social-btn"
          onClick={() => setProviderNote('GitHub sign-up isn’t connected in this preview yet.')}
        >
          <GithubMark /> GitHub
        </button>
        <button
          type="button"
          class="af-social-btn"
          onClick={() => setProviderNote('Google sign-up isn’t connected in this preview yet.')}
        >
          <GoogleMark /> Google
        </button>
      </div>

      {providerNote && (
        <div class="af-alert info">
          <Info size={14} />
          <span>{providerNote}</span>
        </div>
      )}

      <div class="af-divider">or continue with email</div>

      <form
        class="af-form"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <div class="field">
          <label class="label" for="su-name">
            Full name
          </label>
          <div class="input-wrap">
            <User size={16} />
            <input
              id="su-name"
              class={`input${errors.name ? ' af-invalid' : ''}`}
              type="text"
              autocomplete="name"
              placeholder="Nombre completo"
              value={name}
              aria-invalid={errors.name ? 'true' : undefined}
              onInput={(e) => {
                setName(e.currentTarget.value);
                if (errors.name) setErrors((prev) => ({ ...prev, name: undefined }));
              }}
            />
          </div>
          {errors.name && (
            <p class="af-field-msg">
              <CircleX size={13} /> {errors.name}
            </p>
          )}
        </div>

        <div class="field">
          <label class="label" for="su-email">
            Work email
          </label>
          <div class="input-wrap">
            <Mail size={16} />
            <input
              id="su-email"
              class={`input${errors.email ? ' af-invalid' : ''}`}
              type="email"
              inputMode="email"
              autocomplete="email"
              placeholder="you@company.com"
              value={email}
              aria-invalid={errors.email ? 'true' : undefined}
              onInput={(e) => {
                setEmail(e.currentTarget.value);
                if (errors.email) setErrors((prev) => ({ ...prev, email: undefined }));
              }}
            />
          </div>
          {errors.email && (
            <p class="af-field-msg">
              <CircleX size={13} /> {errors.email}
            </p>
          )}
        </div>

        <div class="field">
          <label class="label" for="su-password">
            Password
          </label>
          <div class="input-wrap">
            <Lock size={16} />
            <input
              id="su-password"
              class={`input af-pw${errors.password ? ' af-invalid' : ''}`}
              type={(show ? 'text' : 'password') as 'text'}
              autocomplete="new-password"
              placeholder="Create a strong password"
              value={password}
              aria-invalid={errors.password ? 'true' : undefined}
              onInput={(e) => {
                setPassword(e.currentTarget.value);
                if (errors.password) setErrors((prev) => ({ ...prev, password: undefined }));
              }}
            />
            <span class="suffix">
              <button
                type="button"
                class="af-eye"
                aria-label={show ? 'Hide password' : 'Show password'}
                aria-pressed={show}
                onClick={() => setShow((v) => !v)}
              >
                {show ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </span>
          </div>

          <div class="af-strength" data-score={password ? score : 0}>
            <div class="af-strength-bars" aria-hidden="true">
              <span class="bar" />
              <span class="bar" />
              <span class="bar" />
              <span class="bar" />
            </div>
            <div class="af-strength-meta">
              <span>
                Strength: <strong>{LEVELS[score]}</strong>
              </span>
              <span>{password.length} chars</span>
            </div>
          </div>

          <div class="af-rules">
            {rules.map((rule) => (
              <span class={`af-rule${rule.ok ? ' ok' : ''}`}>
                <span class="af-rule-ico">{rule.ok ? <Check size={11} /> : <span class="af-rule-dot" />}</span>
                {rule.label}
              </span>
            ))}
          </div>

          {errors.password && (
            <p class="af-field-msg">
              <CircleX size={13} /> {errors.password}
            </p>
          )}
        </div>

        <div class="field" style={{ gap: '8px' }}>
          <label class="checkbox">
            <input
              type="checkbox"
              checked={terms}
              onChange={(e) => {
                setTerms(e.currentTarget.checked);
                if (errors.terms) setErrors((prev) => ({ ...prev, terms: undefined }));
              }}
            />
            <span>
              I agree to the <a class="af-link" href="/legal/terms">Terms of Service</a> and{' '}
              <a class="af-link" href="/legal/privacy">Privacy Policy</a>.
            </span>
          </label>
          {errors.terms && (
            <p class="af-field-msg">
              <CircleX size={13} /> {errors.terms}
            </p>
          )}
        </div>

        <button class="btn btn-accent af-submit" type="submit" disabled={loading}>
          {loading ? (
            <>
              <LoaderCircle size={16} class="af-spin" /> Creating account…
            </>
          ) : (
            <>
              Create account <ArrowRight size={15} />
            </>
          )}
        </button>
      </form>

      <p class="af-note">Free to start · no credit card required</p>
    </div>
  );
}
