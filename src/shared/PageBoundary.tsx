import { Component, type ComponentChildren } from "preact";
import { ErrorBlock } from "@/design-system";

/** A page chunk that fails to load (lost connection, new deploy) never leaves a blank screen. */
export class PageBoundary extends Component<{ children: ComponentChildren }, { failed: boolean }> {
  override state = { failed: false };

  static override getDerivedStateFromError() {
    return { failed: true };
  }

  override render() {
    if (!this.state.failed) return <>{this.props.children}</>;
    return (
      <ErrorBlock
        title="No pudimos cargar esta página"
        message="Comprueba tu conexión y vuelve a cargarla."
        retryLabel="Recargar página"
        onRetry={() => location.reload()}
      />
    );
  }
}
