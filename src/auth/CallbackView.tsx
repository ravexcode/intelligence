import { useEffect, useRef, useState } from "preact/hooks";
import { isAbortError, isApiError, navigate, useSession, userMessage, type ErrorCode } from "@/core";
import { ErrorBlock, GlassPanel, Logo, Skeleton } from "@/design-system";
import { useDocumentTitle } from "@/shared";
import { landingAfterLogin } from "@/auth/api";
import "@/auth/auth.css";

/** Failures specific to the callback, on top of the API error codes. */
type CallbackFailure = ErrorCode | "missing_params" | "denied";

interface CallbackParams {
  code: string | null;
  state: string | null;
  /** GitHub sends `error=access_denied` when the user cancels the authorization. */
  error: string | null;
}

function readParams(): CallbackParams {
  const q = new URLSearchParams(typeof location === "undefined" ? "" : location.search);
  return { code: q.get("code"), state: q.get("state"), error: q.get("error") };
}

/** Removes code/state from the address bar and history without re-routing. */
function scrubUrl(): void {
  if (typeof history !== "undefined" && typeof location !== "undefined" && location.search) {
    history.replaceState(history.state, "", location.pathname);
  }
}

const MESSAGES: Partial<Record<CallbackFailure, string>> = {
  missing_params: "Faltan datos de GitHub en esta dirección. Vuelve a entrar desde la pantalla de inicio.",
  denied: "La autorización en GitHub se canceló. Puedes volver a entrar cuando quieras.",
  state_mismatch: "Este inicio de sesión no se empezó en esta pestaña o ya se usó. Vuelve a entrar.",
  unauthenticated: "GitHub no confirmó el inicio de sesión o el enlace caducó. Vuelve a entrar.",
  validation_failed: "Los datos que devolvió GitHub no son válidos. Vuelve a entrar.",
};

export function callbackMessage(code: CallbackFailure): string {
  return MESSAGES[code] ?? userMessage(code as ErrorCode);
}

/**
 * /auth/callback — public. Finishes GitHub OAuth with the API and moves on.
 * The `code` and `state` are read once, removed from the URL, and never shown.
 */
export function CallbackView(_props: Record<string, unknown>) {
  useDocumentTitle("Entrando");
  const { completeCallback } = useSession();
  const [params] = useState(readParams);
  const [failure, setFailure] = useState<{ code: CallbackFailure; requestId: string | null } | null>(null);
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    scrubUrl();
    if (params.error) {
      setFailure({ code: "denied", requestId: null });
      return;
    }
    if (!params.code || !params.state) {
      setFailure({ code: "missing_params", requestId: null });
      return;
    }
    const ctl = new AbortController();
    let alive = true;
    (async () => {
      try {
        const resolved = await completeCallback(params.code as string, params.state as string);
        const target = await landingAfterLogin(resolved, ctl.signal);
        if (alive) navigate(target, true);
      } catch (err) {
        if (!alive || isAbortError(err)) return;
        setFailure(isApiError(err) ? { code: err.code, requestId: err.requestId } : { code: "internal_error", requestId: null });
      }
    })();
    return () => {
      alive = false;
      ctl.abort();
    };
    // Runs once per mount: completeCallback consumes the login intent.
  }, []);

  return (
    <main id="main" class="auth-page">
      <GlassPanel as="section" class="auth-card" aria-labelledby="callback-title" aria-busy={failure ? undefined : "true"}>
        <div class="auth-brand">
          <Logo mode="graphite" size={48} decorative />
          <p class="ds-eyebrow">Intelligence by Ravexcode</p>
        </div>
        <h1 id="callback-title" class="auth-title" tabIndex={-1}>
          {failure ? "No pudimos completar la entrada" : "Entrando"}
        </h1>
        {failure ? (
          <ErrorBlock
            title="Entrada con GitHub sin completar"
            message={callbackMessage(failure.code)}
            requestId={failure.requestId}
            retryLabel="Volver a entrar"
            onRetry={() => navigate("/login", true)}
          />
        ) : (
          <>
            <p class="auth-status" role="status">
              Confirmando tu cuenta de GitHub…
            </p>
            <Skeleton shape="line" count={2} />
          </>
        )}
      </GlassPanel>
    </main>
  );
}
