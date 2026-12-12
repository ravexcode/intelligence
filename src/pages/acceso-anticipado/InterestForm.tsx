import { useEffect, useRef, useState } from "preact/hooks";
import { emailError, submitInterest, type SubmitError } from "@/core/forms";
import { Button, Input } from "@/design-system";
import "@/pages/acceso-anticipado/interest-form.css";

const FAILURES: Record<Exclude<SubmitError, "invalid">, string> = {
  rate_limited: "Hay demasiados intentos seguidos. Espera un momento y vuelve a enviarlo.",
  unavailable: "No pudimos guardar tu registro. Vuelve a intentarlo en unos minutos.",
  network: "No hay conexión con el servidor. Comprueba tu red y vuelve a intentarlo.",
};

/** Sends one email. What the visitor typed stays in the field after any failure. */
export function InterestForm({ url }: { url: string }) {
  const [email, setEmail] = useState("");
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [state, setState] = useState<"idle" | "sending" | "done">("idle");
  const form = useRef<HTMLFormElement>(null);
  const done = useRef<HTMLHeadingElement>(null);
  const request = useRef<AbortController | null>(null);

  useEffect(() => () => request.current?.abort(), []);
  useEffect(() => {
    if (state === "done") done.current?.focus();
  }, [state]);

  function reject(message: string) {
    setFieldError(message);
    form.current?.querySelector("input")?.focus();
  }

  async function onSubmit(e: Event) {
    e.preventDefault();
    if (request.current) return;
    setFailure(null);
    const invalid = emailError(email);
    if (invalid) return reject(invalid);
    setFieldError(null);
    const controller = new AbortController();
    request.current = controller;
    setState("sending");
    try {
      const result = await submitInterest(url, email, controller.signal);
      if (result.ok) return setState("done");
      setState("idle");
      if (result.error === "invalid") reject("Revisa el correo: el servidor no lo aceptó.");
      else setFailure(FAILURES[result.error]);
    } catch {
      // The visitor left the page: there is nothing left to update.
    } finally {
      request.current = null;
    }
  }

  if (state === "done") {
    return (
      <section>
        <h2 ref={done} tabIndex={-1}>
          Registramos tu interés
        </h2>
        <p>Recibimos tu correo. No tienes que hacer nada más.</p>
      </section>
    );
  }

  return (
    <form ref={form} class="interest-form" noValidate onSubmit={onSubmit}>
      <Input
        label="Correo"
        type="email"
        name="email"
        autocomplete="email"
        inputMode="email"
        spellcheck={false}
        required
        value={email}
        error={fieldError}
        onInput={(e) => {
          setEmail(e.currentTarget.value);
          // Once flagged, the error follows the correction.
          if (fieldError) setFieldError(emailError(e.currentTarget.value));
        }}
      />
      <p class="interest-form__note">
        Es el único dato que pedimos. Lee el <a href="/privacidad">aviso de privacidad</a>.
      </p>
      <p class="interest-form__failure" role="alert">
        {failure}
      </p>
      <Button type="submit" variant="primary" size="lg" loading={state === "sending"}>
        Registrar interés
      </Button>
    </form>
  );
}
