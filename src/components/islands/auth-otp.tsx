import { useEffect, useRef, useState } from 'preact/hooks';
import {
  ArrowRight,
  ArrowLeft,
  LoaderCircle,
  RefreshCw,
  KeyRound,
  CircleCheck,
  CircleX,
  Info,
  MailCheck,
} from 'lucide-preact';

const LENGTH = 6;
const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export default function AuthOtp() {
  const [digits, setDigits] = useState<string[]>(() => Array(LENGTH).fill(''));
  const inputs = useRef<Array<HTMLInputElement | null>>([]);
  const [seconds, setSeconds] = useState(30);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);
  const [mode, setMode] = useState<'otp' | 'recovery'>('otp');
  const [recovery, setRecovery] = useState('');

  useEffect(() => {
    if (seconds <= 0) return;
    const timer = setTimeout(() => setSeconds((s) => s - 1), 1000);
    return () => clearTimeout(timer);
  }, [seconds]);

  useEffect(() => {
    inputs.current[0]?.focus();
  }, []);

  const code = digits.join('');
  const complete = code.length === LENGTH;

  function focusAt(index: number) {
    const el = inputs.current[index];
    if (el) {
      el.focus();
      el.select();
    }
  }

  function distribute(raw: string, start = 0) {
    const chars = raw
      .replace(/\D/g, '')
      .slice(0, LENGTH - start)
      .split('');
    if (chars.length === 0) return;
    setDigits((prev) => {
      const next = [...prev];
      chars.forEach((char, idx) => {
        next[start + idx] = char;
      });
      return next;
    });
    setError('');
    focusAt(Math.min(start + chars.length, LENGTH - 1));
  }

  function handleInput(index: number, value: string) {
    const raw = value.replace(/\D/g, '');
    if (!raw) {
      setDigits((prev) => {
        const next = [...prev];
        next[index] = '';
        return next;
      });
      return;
    }
    if (raw.length > 1) {
      distribute(raw, index);
      return;
    }
    setDigits((prev) => {
      const next = [...prev];
      next[index] = raw;
      return next;
    });
    setError('');
    if (index < LENGTH - 1) focusAt(index + 1);
  }

  function handleKey(e: KeyboardEvent, index: number) {
    if (e.key === 'Backspace') {
      e.preventDefault();
      setError('');
      if (digits[index]) {
        setDigits((prev) => {
          const next = [...prev];
          next[index] = '';
          return next;
        });
      } else if (index > 0) {
        setDigits((prev) => {
          const next = [...prev];
          next[index - 1] = '';
          return next;
        });
        focusAt(index - 1);
      }
    } else if (e.key === 'ArrowLeft' && index > 0) {
      e.preventDefault();
      focusAt(index - 1);
    } else if (e.key === 'ArrowRight' && index < LENGTH - 1) {
      e.preventDefault();
      focusAt(index + 1);
    } else if (e.key === 'Home') {
      e.preventDefault();
      focusAt(0);
    } else if (e.key === 'End') {
      e.preventDefault();
      focusAt(LENGTH - 1);
    }
  }

  function handlePaste(e: ClipboardEvent) {
    const raw = (e.clipboardData?.getData('text') ?? '').replace(/\D/g, '');
    if (!raw) return;
    e.preventDefault();
    distribute(raw, 0);
  }

  function resend() {
    setSeconds(30);
    setDigits(Array(LENGTH).fill(''));
    setError('');
    setNotice('A fresh code is on its way to your inbox.');
    focusAt(0);
  }

  async function verify() {
    if (!complete) {
      setError('Enter all six digits to continue.');
      focusAt(digits.findIndex((d) => !d));
      return;
    }
    setError('');
    setNotice('');
    setLoading(true);
    await wait(900);
    setLoading(false);
    if (code === '000000') {
      setError('That code is invalid or expired. Request a new one and try again.');
      setDigits(Array(LENGTH).fill(''));
      focusAt(0);
      return;
    }
    setDone(true);
  }

  async function submitRecovery() {
    if (recovery.replace(/\s/g, '').length < 8) {
      setError('Recovery codes are at least 8 characters.');
      return;
    }
    setError('');
    setLoading(true);
    await wait(900);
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
          <h3>Email verified</h3>
          <p>Your address is confirmed. You’re ready to enter the workspace.</p>
          <a href="/dashboard" class="btn btn-accent">
            Continue to dashboard <ArrowRight size={15} />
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
        <h2 class="af-title">Verify your email</h2>
        <p class="af-sub">
          We sent a 6-digit code to your inbox. Enter it below to activate your workspace.
        </p>
      </header>

      {notice && (
        <div class="af-alert info">
          <Info size={14} />
          <span>{notice}</span>
        </div>
      )}
      {error && (
        <div class="af-alert error" role="alert">
          <CircleX size={14} />
          <span>{error}</span>
        </div>
      )}

      {mode === 'otp' ? (
        <form
          class="af-form"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            void verify();
          }}
        >
          <div class="field">
            <span class="label" id="otp-label">
              Verification code
            </span>
            <div class="af-otp" role="group" aria-labelledby="otp-label">
              {digits.map((digit, i) => (
                <input
                  key={i}
                  ref={(el) => {
                    inputs.current[i] = el;
                  }}
                  class={digit ? 'filled' : ''}
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  maxLength={1}
                  autocomplete={i === 0 ? 'one-time-code' : 'off'}
                  aria-label={`Digit ${i + 1} of ${LENGTH}`}
                  value={digit}
                  onInput={(e) => handleInput(i, e.currentTarget.value)}
                  onKeyDown={(e) => handleKey(e, i)}
                  onPaste={handlePaste}
                  onFocus={(e) => e.currentTarget.select()}
                />
              ))}
            </div>
          </div>

          <div class="af-resend">
            <span>Didn’t get the code?</span>
            <button type="button" onClick={resend} disabled={seconds > 0}>
              {seconds > 0 ? (
                <>
                  <RefreshCw size={12} class="af-timer-ico" /> Resend in 0:{String(seconds).padStart(2, '0')}
                </>
              ) : (
                'Resend code'
              )}
            </button>
          </div>

          <button class="btn btn-accent af-submit" type="submit" disabled={loading}>
            {loading ? (
              <>
                <LoaderCircle size={16} class="af-spin" /> Verifying…
              </>
            ) : (
              <>
                Verify email <ArrowRight size={15} />
              </>
            )}
          </button>

          <button
            type="button"
            class="af-forgot af-centered"
            onClick={() => {
              setMode('recovery');
              setError('');
              setNotice('');
            }}
          >
            Use a recovery code instead
          </button>
        </form>
      ) : (
        <form
          class="af-form af-recovery-panel"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            void submitRecovery();
          }}
        >
          <p>
            <strong>Recovery code</strong> — enter one of the single-use codes you saved when you created
            your account.
          </p>
          <div class="field">
            <label class="label" for="otp-recovery">
              Recovery code
            </label>
            <div class="input-wrap">
              <KeyRound size={16} />
              <input
                id="otp-recovery"
                class="input"
                type="text"
                autocomplete="off"
                placeholder="subq-recovery-…"
                value={recovery}
                onInput={(e) => setRecovery(e.currentTarget.value)}
              />
            </div>
          </div>
          <button class="btn btn-ghost af-submit" type="submit" disabled={loading}>
            {loading ? (
              <>
                <LoaderCircle size={16} class="af-spin" /> Checking…
              </>
            ) : (
              <>
                Use recovery code <CircleCheck size={15} />
              </>
            )}
          </button>
          <div class="af-resend">
            <button type="button" class="af-back" onClick={() => { setMode('otp'); setError(''); }}>
              <ArrowLeft size={13} /> Back to code
            </button>
            <a href="/auth/recovery">Reset password</a>
          </div>
        </form>
      )}

      <p class="af-note">Demo build · any 6 digits except 000000 will verify</p>
    </div>
  );
}
