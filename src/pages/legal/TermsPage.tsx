import "@/pages/pages.css";

export function TermsPage(_props: { path?: string }) {
  return (
    <div class="page page--text">
      <div class="page__intro">
        <h1>Términos</h1>
        <p class="page__lead">Estos términos cubren solo el uso de este sitio. Intelligence todavía no es un servicio disponible.</p>
      </div>
      <section aria-labelledby="information">
        <h2 id="information">La información del sitio</h2>
        <p>
          El sitio describe un proyecto en construcción. Las funciones, el orden y el alcance pueden cambiar. Nada de lo publicado aquí es
          una oferta ni un compromiso de entrega.
        </p>
      </section>
      <section aria-labelledby="registration">
        <h2 id="registration">El registro de interés</h2>
        <p>Registrar tu interés no crea una cuenta, no tiene costo y no garantiza acceso, fecha ni respuesta.</p>
      </section>
      <section aria-labelledby="brand">
        <h2 id="brand">Marcas de terceros</h2>
        <p>Zed, VSCode y ChatGPT pertenecen a sus dueños. Los mencionamos para explicar la idea; no implica una relación con ellos.</p>
      </section>
    </div>
  );
}
