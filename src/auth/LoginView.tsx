import { useEffect, useState } from "preact/hooks";
import { ApiError, isApiError, navigate, takeReturnTo, useSession, userMessage } from "@/core";
import { Button, ErrorBlock, GlassPanel, Logo } from "@/design-system";
import { useDocumentTitle } from "@/shared";
import { GITHUB_SCOPES } from "@/auth/api";
import "@/auth/auth.css";

const DEFAULT_AFTER_LOGIN = "/projects";

/**
 * /login — public, outside the AppShell. Starts GitHub OAuth through the API
 * and explains the scopes it requests. Already signed in: goes to the stored
 * return path or /projects.
 */
export function LoginView(_props: Record<string, unknown>) {
  useDocumentTitle("Entrar");
  const { status, login } = useSession();
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);

  useEffect(() => {
    if (status === "authenticated") navigate(takeReturnTo() ?? DEFAULT_AFTER_LOGIN, true);
  }, [status]);

  const start = async () => {
    if (starting) return;
    setStarting(true);
    setError(null);
    try {
      // On success the browser leaves for GitHub, so the loading state stays.
      await login();
    } catch (err) {
      setError(isApiError(err) ? err : new ApiError({ status: 0, code: "internal_error" }));
      setStarting(false);
    }
  };

  const redirecting = status === "authenticated";

  return (
    <main id="main" class="auth-page">
      <GlassPanel as="section" class="auth-card" aria-labelledby="login-title">
        <div class="auth-brand">
          <Logo mode="graphite" size={48} decorative />
          <p class="ds-eyebrow">Intelligence by Ravexcode</p>
        </div>

        <h1 id="login-title" class="auth-title" tabIndex={-1}>
          Entrar
        </h1>

        {status === "expired" && (
          <p class="auth-notice" role="status">
            Tu sesión expiró. Vuelve a entrar con GitHub para continuar donde estabas.
          </p>
        )}

        {redirecting ? (
          <p class="auth-status" role="status" aria-busy="true">
            Ya tienes una sesión abierta. Abriendo la app…
          </p>
        ) : (
          <>
            <p class="auth-lead">
              Intelligence organiza los issues, los workflows de GitHub y las revisiones de tus proyectos, con uno o
              varios repositorios. Entras con tu cuenta de GitHub.
            </p>

            <section class="auth-scopes" aria-labelledby="scopes-title">
              <h2 id="scopes-title">Qué permisos pedimos a GitHub</h2>
              <ul class="auth-scopes__list">
                {GITHUB_SCOPES.map((s) => (
                  <li key={s.scope} class="auth-scopes__item">
                    <code class="ds-mono auth-scopes__scope">{s.scope}</code>
                    <span>{s.reason}</span>
                  </li>
                ))}
              </ul>
              <p class="auth-note">
                Estos permisos no dan acceso a tus repositorios. Los repositorios se conectan después, en cada proyecto, a
                través de la GitHub App de Intelligence instalada en tu cuenta u organización. El token que GitHub
                entrega se queda en el servidor de Intelligence y no llega a este navegador.
              </p>
            </section>

            {error && (
              <ErrorBlock
                title="No pudimos iniciar la entrada con GitHub"
                message={userMessage(error.code)}
                requestId={error.requestId}
              />
            )}

            <Button variant="primary" size="lg" block loading={starting} onClick={() => void start()}>
              Entrar con GitHub
            </Button>

            <p class="auth-note">
              La sesión se guarda solo en la memoria de esta pestaña: si recargas la página o la cierras, tendrás que
              volver a entrar.
            </p>
          </>
        )}
      </GlassPanel>
    </main>
  );
}
