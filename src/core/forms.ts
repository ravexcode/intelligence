/**
 * The only place that sends a public form. It never logs what was typed and
 * never exposes the text of a server error.
 */
export type SubmitError = "invalid" | "rate_limited" | "unavailable" | "network";
export type SubmitResult = { ok: true } | { ok: false; error: SubmitError };

const TIMEOUT_MS = 15_000;
/** RFC 5321 limit for an address. */
const EMAIL_MAX = 254;

export function emailError(value: string): string | null {
  const email = value.trim();
  if (!email) return "Escribe tu correo.";
  if (email.length > EMAIL_MAX || !/^[^\s@]+@[^\s@]+\.[^\s@.]{2,}$/.test(email)) {
    return "Escribe un correo válido, como nombre@ejemplo.com.";
  }
  return null;
}

function errorFor(status: number): SubmitError {
  if (status === 400 || status === 422) return "invalid";
  if (status === 429) return "rate_limited";
  return "unavailable";
}

/** Rejects only when `signal` cancels it (the visitor left the page). */
export async function submitInterest(url: string, email: string, signal: AbortSignal): Promise<SubmitResult> {
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ email: email.trim() }),
      credentials: "omit",
      signal: AbortSignal.any([signal, AbortSignal.timeout(TIMEOUT_MS)]),
    });
    return res.ok ? { ok: true } : { ok: false, error: errorFor(res.status) };
  } catch (err) {
    if (signal.aborted) throw err;
    return { ok: false, error: "network" };
  }
}
