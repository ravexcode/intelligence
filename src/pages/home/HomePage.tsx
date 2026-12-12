import { Button } from "@/design-system";
import { CTA } from "@/layout/SiteLayout";
import "@/pages/pages.css";
import "@/pages/home/home.css";

const GOALS = [
  ["Seguir el trabajo", "Registrar lo que hace el equipo, en proyectos con uno o varios repositorios."],
  ["Armar los flujos a mano", "Deadlines, releases, reuniones y definiciones, como el equipo decida organizarlos."],
  ["Revisar antes de publicar", "Que una persona apruebe cada merge y cada despliegue, y que esa aprobación quede registrada."],
  ["Guardar las definiciones", "Mantener lo que el equipo decide conectado con el trabajo y con el código."],
] as const;

const ENTRIES = [
  ["Website", "El trabajo del equipo"],
  ["App", "El editor de código"],
  ["Integraciones", "Las herramientas que ya usas"],
] as const;

export function HomePage(_props: { path?: string }) {
  return (
    <div class="page">
      <div class="home-hero">
        <div class="page__intro">
          <h1>Desarrollar con IA, sin perder el hilo del equipo.</h1>
          <p class="page__lead">
            Intelligence es un proyecto de Ravexcode para equipos que crean aplicaciones con inteligencia artificial. Quiere reunir
            el trabajo, las revisiones y las decisiones en un solo lugar.
          </p>
          <p class="home-status">Está en construcción. Todavía no se puede usar.</p>
          <div class="page__actions">
            <Button href={CTA.href} variant="primary" size="lg">
              {CTA.label}
            </Button>
            <a href="/producto">Conocer la idea</a>
          </div>
        </div>
        <figure class="home-map">
          <ul>
            {ENTRIES.map(([name, what]) => (
              <li key={name}>
                <strong>{name}</strong>
                <span>{what}</span>
              </li>
            ))}
          </ul>
          <figcaption>Tres entradas previstas, una sola API.</figcaption>
        </figure>
      </div>

      <section aria-labelledby="goals">
        <h2 id="goals">Qué queremos que haga</h2>
        <dl class="rows">
          {GOALS.map(([name, text]) => (
            <div key={name}>
              <dt>{name}</dt>
              <dd>{text}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section aria-labelledby="stage">
        <h2 id="stage">En qué punto está</h2>
        <p>
          Hoy existen este sitio y una API en desarrollo. Las pantallas del producto aún no están diseñadas, así que no vas a encontrar
          capturas, precios ni fecha de lanzamiento.
        </p>
        <p>
          <a href="/roadmap">Ver el orden de construcción</a>
        </p>
      </section>
    </div>
  );
}
