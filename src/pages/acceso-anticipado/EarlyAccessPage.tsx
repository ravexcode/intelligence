import { readConfig } from "@/config";
import { InterestForm } from "@/pages/acceso-anticipado/InterestForm";
import "@/pages/pages.css";

export function EarlyAccessPage(_props: { path?: string }) {
  const { interestUrl } = readConfig();
  return (
    <div class="page page--text">
      <div class="page__intro">
        <h1>Acceso anticipado</h1>
        <p class="page__lead">
          Intelligence todavía no se puede usar. Este registro sirve para saber a quién le interesa el proyecto. No garantiza un lugar ni
          una fecha de acceso.
        </p>
      </div>
      {interestUrl ? (
        <InterestForm url={interestUrl} />
      ) : (
        <section aria-labelledby="closed">
          <h2 id="closed">El registro aún no está abierto</h2>
          <p>Estamos preparando la parte que recibe los registros. Hasta que funcione, esta página no pide ningún dato.</p>
          <p>
            <a href="/roadmap">Ver en qué punto está el proyecto</a>
          </p>
        </section>
      )}
    </div>
  );
}
