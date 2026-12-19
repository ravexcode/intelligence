import { useEffect, useState } from 'preact/hooks';
import { ArrowRight, CircleCheck, LoaderCircle } from 'lucide-preact';
import { setAccessToken } from '../../lib/api';

type Status =
  | { kind: 'loading' }
  | { kind: 'success' }
  | { kind: 'error'; message: string };

/**
 * Lands after the backend OAuth callback. The backend redirects with the
 * issued JWT in the URL fragment (`#token=…`) or `#error=…`, so the token
 * never reaches a server log.
 */
export default function AuthCallback() {
  const [status, setStatus] = useState<Status>({ kind: 'loading' });

  useEffect(() => {
    const params = new URLSearchParams(window.location.hash.replace(/^#/, ''));
    const token = params.get('token');
    const error = params.get('error');
    // Drop the token from the address bar/history before navigating away.
    window.history.replaceState(null, '', window.location.pathname);

    if (token) {
      setAccessToken(token);
      setStatus({ kind: 'success' });
      window.location.replace('/dashboard');
      return;
    }

    setStatus({
      kind: 'error',
      message: error ?? 'The sign-in was cancelled before it finished.',
    });
  }, []);

  if (status.kind === 'error') {
    return (
      <div class="af">
        <header class="af-head">
          <h2 class="af-title">Sign-in failed</h2>
          <p class="af-sub">{status.message}</p>
        </header>
        <a href="/auth/signin" class="btn btn-accent af-submit">
          Back to sign in <ArrowRight size={15} />
        </a>
      </div>
    );
  }

  const done = status.kind === 'success';

  return (
    <div class="af">
      <div class="af-success">
        <span class="af-success-ico">
          {done ? <CircleCheck size={30} /> : <LoaderCircle size={30} class="af-spin" />}
        </span>
        <h3>{done ? 'You’re in' : 'Finishing sign-in'}</h3>
        <p>
          {done
            ? 'Opening your workspace…'
            : 'Checking the GitHub response and opening your workspace.'}
        </p>
      </div>
    </div>
  );
}
