import { readConfig } from "@/config";
import "@/pages/pages.css";

/** Describes what the code does today. Change it together with the form or the hosting. */
export function PrivacyPage(_props: { path?: string }) {
  const open = readConfig().interestUrl !== null;
  return (
    <div class="page page--text">
      <div class="page__intro">
        <h1>Aviso de privacidad</h1>
        <p class="page__lead">Este aviso cubre solo el sitio público de Intelligence by Ravexcode.</p>
      </div>
      <section aria-labelledby="collected">
        <h2 id="collected">Qué datos pedimos</h2>
        {open ? (
          <p>Solo el correo que escribes en el formulario de acceso anticipado. Lo usamos para registrar tu interés en el proyecto.</p>
        ) : (
          <p>Ninguno por ahora. El formulario de acceso anticipado está cerrado. Cuando abra, pedirá solo tu correo.</p>
        )}
      </section>
      <section aria-labelledby="not-collected">
        <h2 id="not-collected">Qué no hacemos</h2>
        <p>Este sitio no usa cookies, analítica ni publicidad. No carga fuentes ni scripts de terceros.</p>
      </section>
      <section aria-labelledby="hosting">
        <h2 id="hosting">Registros técnicos</h2>
        <p>Como cualquier sitio web, el servicio que lo aloja puede procesar datos técnicos de la conexión, como la dirección IP.</p>
      </section>
      <section aria-labelledby="pending">
        <h2 id="pending">Qué falta en este aviso</h2>
        <p>
          Aún no están definidos el plazo de conservación ni el medio para pedir el acceso, la corrección o el borrado de un registro. Los
          publicaremos aquí.
        </p>
      </section>
    </div>
  );
}
