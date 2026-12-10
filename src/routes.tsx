import Router from "preact-router";

function Placeholder({ name }: { name: string; path?: string; default?: boolean }) {
  return <main><h1>{name}</h1></main>;
}

/** Root routes. Each domain is loaded lazily once its section is built. */
export function AppRoutes() {
  return (
    <Router>
      <Placeholder path="/" name="Intelligence" />
      <Placeholder default name="No encontrado" />
    </Router>
  );
}
