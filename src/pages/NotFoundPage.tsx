import "@/pages/pages.css";

export function NotFoundPage(_props: { default?: boolean }) {
  return (
    <div class="page page--text">
      <div class="page__intro">
        <h1>Página no encontrada</h1>
        <p class="page__lead">Esta dirección no existe o cambió de lugar.</p>
        <a href="/">Ir al inicio</a>
      </div>
    </div>
  );
}
