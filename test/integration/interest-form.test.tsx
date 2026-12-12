import { render, screen, waitFor } from "@testing-library/preact";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EarlyAccessPage } from "@/pages/acceso-anticipado/EarlyAccessPage";
import { PrivacyPage } from "@/pages/legal/PrivacyPage";

const field = () => screen.getByRole("textbox", { name: /Correo/ }) as HTMLInputElement;
const submit = () => screen.getByRole("button", { name: "Registrar interés" });

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("registration closed", () => {
  beforeEach(() => vi.stubEnv("VITE_INTEREST_PATH", ""));

  it("asks for no data and says why", () => {
    render(<EarlyAccessPage />);
    expect(screen.getByRole("heading", { name: "El registro aún no está abierto" })).toBeTruthy();
    expect(screen.queryByRole("textbox")).toBeNull();
  });

  it("the privacy notice agrees", () => {
    render(<PrivacyPage />);
    expect(screen.getByText(/Ninguno por ahora/)).toBeTruthy();
  });
});

describe("registration open", () => {
  beforeEach(() => {
    vi.stubEnv("VITE_API_URL", "https://api.example.test");
    vi.stubEnv("VITE_INTEREST_PATH", "x");
  });

  it("points to an invalid email without calling the API", async () => {
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    render(<EarlyAccessPage />);
    await userEvent.type(field(), "persona");
    await userEvent.click(submit());
    expect(field().getAttribute("aria-invalid")).toBe("true");
    expect(document.activeElement).toBe(field());
    expect(fetch).not.toHaveBeenCalled();
    await userEvent.type(field(), "@example.test");
    expect(field().hasAttribute("aria-invalid")).toBe(false);
  });

  it("sends once, keeps the email after a failure, and confirms on success", async () => {
    let answer: (r: Response) => void = () => {};
    const fetch = vi.fn(() => new Promise<Response>((resolve) => (answer = resolve)));
    vi.stubGlobal("fetch", fetch);
    render(<EarlyAccessPage />);
    await userEvent.type(field(), "persona@example.test{Enter}{Enter}");
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(submit().getAttribute("aria-busy")).toBe("true");
    answer(new Response("internal detail", { status: 503 }));
    expect(await screen.findByText(/No pudimos guardar tu registro/)).toBeTruthy();
    expect(screen.queryByText(/internal detail/)).toBeNull();
    expect(field().value).toBe("persona@example.test");

    await userEvent.click(submit());
    answer(new Response(null, { status: 204 }));
    const heading = await screen.findByRole("heading", { name: "Registramos tu interés" });
    await waitFor(() => expect(document.activeElement).toBe(heading));
  });
});
