import { useState } from 'preact/hooks';
import {
  Mail,
  Lock,
  Eye,
  EyeOff,
  ArrowRight,
  Info,
  LoaderCircle,
  CircleCheck,
  CircleX,
} from 'lucide-preact';
import { api, errorMessage, setAccessToken } from '../../lib/api';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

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

type Errors = { email?: string; password?: string };

export default function AuthSigninForm() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [remember, setRemember] = useState(true);
  const [errors, setErrors] = useState<Errors>({});
  const [providerNote, setProviderNote] = useState('');
  const [formError, setFormError] = useState('');
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);

  async function submit() {
    const next: Errors = {};
    if (!email.trim()) next.email = 'Enter your email address.';
    else if (!EMAIL_RE.test(email.trim())) next.email = 'That email address doesn’t look right.';
    if (!password) next.password = 'Enter your password.';
    else if (password.length < 8) next.password = 'Passwords are at least 8 characters.';

    setErrors(next);
    if (Object.keys(next).length > 0) return;

    setProviderNote('');
    setFormError('');
    setLoading(true);
    try {
      const { accessToken } = await api.login(email.trim(), password);
      setAccessToken(accessToken, remember);
      setDone(true);
    } catch (error) {
      setFormError(errorMessage(error));
    } finally {
      setLoading(false);
    }
  }

  if (done) {
    return (
      <div class="af">
        <div class="af-success">
          <span class="af-success-ico">
            <CircleCheck size={30} />
          </span>
          <h3>You’re in</h3>
          <p>
            Signed in as <strong>{email.trim()}</strong>. Your workspace is ready when you are.
          </p>
          <a href="/dashboard" class="btn btn-accent">
            Open dashboard <ArrowRight size={15} />
          </a>
          <button type="button" class="af-forgot" onClick={() => setDone(false)}>
            Use another account
          </button>
        </div>
      </div>
    );
  }

  return (
    <div class="af">
      <header class="af-head">
        <h2 class="af-title">Welcome back</h2>
        <p class="af-sub">
          Sign in to continue to your workspace. New to Intelligence?{' '}
          <a class="af-link" href="/auth/signup">
            Create an account
          </a>
          .
        </p>
      </header>

      <div class="af-social">
        <button
          type="button"
          class="af-social-btn"
          onClick={() => setProviderNote('GitHub sign-in isn’t connected in this preview yet.')}
        >
          <GithubMark /> GitHub
        </button>
        <button
          type="button"
          class="af-social-btn"
          onClick={() => setProviderNote('Google sign-in isn’t connected in this preview yet.')}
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

      {formError && (
        <div class="af-alert error" role="alert">
          <CircleX size={14} />
          <span>{formError}</span>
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
          <label class="label" for="si-email">
            Email
          </label>
          <div class="input-wrap">
            <Mail size={16} />
            <input
              id="si-email"
              class={`input${errors.email ? ' af-invalid' : ''}`}
              type="email"
              inputMode="email"
              autocomplete="email"
              placeholder="you@company.com"
              value={email}
              aria-invalid={errors.email ? 'true' : undefined}
              aria-describedby={errors.email ? 'si-email-err' : undefined}
              onInput={(e) => {
                setEmail(e.currentTarget.value);
                if (errors.email) setErrors((prev) => ({ ...prev, email: undefined }));
              }}
            />
          </div>
          {errors.email && (
            <p class="af-field-msg" id="si-email-err">
              <CircleX size={13} /> {errors.email}
            </p>
          )}
        </div>

        <div class="field">
          <label class="label" for="si-password">
            Password
          </label>
          <div class="input-wrap">
            <Lock size={16} />
            <input
              id="si-password"
              class={`input af-pw${errors.password ? ' af-invalid' : ''}`}
              type={(show ? 'text' : 'password') as 'text'}
              autocomplete="current-password"
              placeholder="••••••••"
              value={password}
              aria-invalid={errors.password ? 'true' : undefined}
              aria-describedby={errors.password ? 'si-pw-err' : undefined}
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
          {errors.password && (
            <p class="af-field-msg" id="si-pw-err">
              <CircleX size={13} /> {errors.password}
            </p>
          )}
        </div>

        <div class="af-row">
          <label class="checkbox">
            <input
              type="checkbox"
              checked={remember}
              onChange={(e) => setRemember(e.currentTarget.checked)}
            />
            <span>Remember me for 30 days</span>
          </label>
          <a class="af-forgot" href="/auth/recovery">
            Forgot password?
          </a>
        </div>

        <button class="btn btn-accent af-submit" type="submit" disabled={loading}>
          {loading ? (
            <>
              <LoaderCircle size={16} class="af-spin" /> Signing in…
            </>
          ) : (
            <>
              Sign in <ArrowRight size={15} />
            </>
          )}
        </button>
      </form>

      <p class="af-note">Connected to the Intelligence API</p>
    </div>
  );
}
