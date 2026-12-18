import { Fragment } from 'preact';
import { useMemo, useState } from 'preact/hooks';
import {
  Mail,
  Lock,
  Eye,
  EyeOff,
  ArrowRight,
  ArrowLeft,
  Check,
  CircleCheck,
  CircleX,
  LoaderCircle,
  ShieldCheck,
  KeyRound,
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
const STEP_LABELS = ['Email', 'Code', 'Password'];

export default function AuthRecoveryFlow() {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [show, setShow] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);

  const score = useMemo(() => scorePassword(password), [password]);
  const rules = [
    { label: '8+ characters', ok: password.length >= 8 },
    { label: 'Upper & lowercase', ok: /[a-z]/.test(password) && /[A-Z]/.test(password) },
    { label: 'A number', ok: /\d/.test(password) },
    { label: 'A symbol', ok: /[^A-Za-z0-9]/.test(password) },
  ];

  async function sendCode() {
    setError('');
    setNotice('');
    if (!email.trim()) return setError('Enter the email on your account.');
    if (!EMAIL_RE.test(email.trim())) return setError('That email address doesn’t look right.');

    setLoading(true);
    await wait(850);
    setLoading(false);
    setStep(2);
    setNotice(`We sent a 6-character code to ${email.trim()}.`);
  }

  async function verifyCode() {
    setError('');
    if (code.trim().length !== 6) return setError('Enter the full 6-character code.');

    setLoading(true);
    await wait(800);
    setLoading(false);
    setNotice('');
    setStep(3);
  }

  async function updatePassword() {
    setError('');
    if (password.length < 8) return setError('Use at least 8 characters.');
    if (score < 2) return setError('Mix in more variety to strengthen your password.');
    if (confirm !== password) return setError('The two passwords don’t match.');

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
            <ShieldCheck size={30} />
          </span>
          <h3>Password updated</h3>
          <p>Your password has been changed. Sign in with your new credentials to continue.</p>
          <a href="/auth/signin" class="btn btn-accent">
            Sign in <ArrowRight size={15} />
          </a>
        </div>
      </div>
    );
  }

  return (
    <div class="af">
      <header class="af-head">
        <h2 class="af-title">
          {step === 1 ? 'Reset your password' : step === 2 ? 'Enter your code' : 'Choose a new password'}
        </h2>
        <p class="af-sub">
          {step === 1
            ? 'Enter the email tied to your Intelligence account and we’ll send a reset code.'
            : step === 2
              ? 'Check your inbox for the 6-character code. It expires in 15 minutes.'
              : 'Make it memorable, make it strong. You can use a passphrase.'}
        </p>
      </header>

      <div class="af-steps" aria-label="Recovery progress">
        {STEP_LABELS.map((label, i) => {
          const n = (i + 1) as 1 | 2 | 3;
          const state = step === n ? 'active' : step > n ? 'done' : '';
          return (
            <Fragment key={label}>
              {i > 0 && <span class={`af-step-line${step > i ? ' done' : ''}`} aria-hidden="true" />}
              <div class={`af-step ${state}`} aria-current={step === n ? 'step' : undefined}>
                <span class="af-step-dot">{step > n ? <Check size={12} /> : n}</span>
                <span class="af-step-label">{label}</span>
              </div>
            </Fragment>
          );
        })}
      </div>

      {notice && (
        <div class="af-alert info">
          <Info size={14} />
          <span>{notice}</span>
        </div>
      )}
      {error && (
        <div class="af-alert error">
          <CircleX size={14} />
          <span>{error}</span>
        </div>
      )}

      {step === 1 && (
        <form
          class="af-form af-panel"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            void sendCode();
          }}
        >
          <div class="field">
            <label class="label" for="rc-email">
              Account email
            </label>
            <div class="input-wrap">
              <Mail size={16} />
              <input
                id="rc-email"
                class="input"
                type="email"
                inputMode="email"
                autocomplete="email"
                placeholder="you@company.com"
                value={email}
                onInput={(e) => setEmail(e.currentTarget.value)}
              />
            </div>
          </div>
          <button class="btn btn-accent af-submit" type="submit" disabled={loading}>
            {loading ? (
              <>
                <LoaderCircle size={16} class="af-spin" /> Sending code…
              </>
            ) : (
              <>
                Send reset code <ArrowRight size={15} />
              </>
            )}
          </button>
          <p class="af-foot">
            Remembered it?{' '}
            <a class="af-link" href="/auth/signin">
              Back to sign in
            </a>
          </p>
        </form>
      )}

      {step === 2 && (
        <form
          class="af-form af-panel"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            void verifyCode();
          }}
        >
          <div class="field">
            <label class="label" for="rc-code">
              Reset code
            </label>
            <input
              id="rc-code"
              class="input af-code"
              type="text"
              inputMode="text"
              autocomplete="one-time-code"
              placeholder="XXXXXX"
              maxLength={6}
              value={code}
              onInput={(e) => setCode(e.currentTarget.value.replace(/[^a-zA-Z0-9]/g, '').toUpperCase())}
            />
          </div>
          <button class="btn btn-accent af-submit" type="submit" disabled={loading}>
            {loading ? (
              <>
                <LoaderCircle size={16} class="af-spin" /> Verifying…
              </>
            ) : (
              <>
                Verify code <ArrowRight size={15} />
              </>
            )}
          </button>
          <div class="af-resend">
            <button type="button" class="af-back" onClick={() => { setStep(1); setError(''); setNotice(''); }}>
              <ArrowLeft size={13} /> Change email
            </button>
            <button
              type="button"
              onClick={() => {
                setCode('');
                setError('');
                setNotice(`A new code is on its way to ${email.trim()}.`);
              }}
            >
              Resend code
            </button>
          </div>
        </form>
      )}

      {step === 3 && (
        <form
          class="af-form af-panel"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            void updatePassword();
          }}
        >
          <div class="field">
            <label class="label" for="rc-password">
              New password
            </label>
            <div class="input-wrap">
              <Lock size={16} />
              <input
                id="rc-password"
                class="input af-pw"
                type={(show ? 'text' : 'password') as 'text'}
                autocomplete="new-password"
                placeholder="Create a strong password"
                value={password}
                onInput={(e) => setPassword(e.currentTarget.value)}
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
                  <span class="af-rule-ico">
                    {rule.ok ? <Check size={11} /> : <span class="af-rule-dot" />}
                  </span>
                  {rule.label}
                </span>
              ))}
            </div>
          </div>

          <div class="field">
            <label class="label" for="rc-confirm">
              Confirm password
            </label>
            <div class="input-wrap">
              <KeyRound size={16} />
              <input
                id="rc-confirm"
                class={`input af-pw${confirm && confirm !== password ? ' af-invalid' : ''}`}
                type={(show ? 'text' : 'password') as 'text'}
                autocomplete="new-password"
                placeholder="Repeat your password"
                value={confirm}
                onInput={(e) => setConfirm(e.currentTarget.value)}
              />
            </div>
            {confirm && confirm !== password && (
              <p class="af-field-msg">
                <CircleX size={13} /> Passwords don’t match yet.
              </p>
            )}
          </div>

          <button class="btn btn-accent af-submit" type="submit" disabled={loading}>
            {loading ? (
              <>
                <LoaderCircle size={16} class="af-spin" /> Updating…
              </>
            ) : (
              <>
                Update password <CircleCheck size={16} />
              </>
            )}
          </button>
          <button type="button" class="af-back" onClick={() => { setStep(2); setError(''); }}>
            <ArrowLeft size={13} /> Back to code
          </button>
        </form>
      )}
    </div>
  );
}
