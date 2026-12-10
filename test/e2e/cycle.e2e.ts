import { expect, test } from "@playwright/test";
import { openProject, openSection, signIn } from "./helpers";

test("project, repo, issue and review request, from sign in", async ({ page }) => {
  await signIn(page);
  await page.getByRole("button", { name: "Crear proyecto" }).first().click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel(/Nombre/).fill("Proyecto de extremo a extremo");
  await dialog.getByRole("button", { name: "Crear proyecto" }).click();
  if (!(await page.getByRole("heading", { level: 1, name: "Proyecto de extremo a extremo" }).isVisible())) {
    await page.getByRole("link", { name: "Proyecto de extremo a extremo" }).click();
  }

  await page.getByRole("textbox", { name: /Propietario/ }).fill("acme-demo");
  await page.getByRole("textbox", { name: /^Repositorio/ }).fill("repo-nuevo");
  await page.getByRole("textbox", { name: /ID de instalación/ }).fill("4242");
  await page.getByRole("button", { name: "Conectar repositorio" }).click();
  await expect(page.getByText("acme-demo/repo-nuevo", { exact: true }).first()).toBeVisible();

  await openSection(page, "Issues");
  await page.getByRole("button", { name: "Crear issue" }).first().click();
  await page.getByRole("dialog").getByLabel(/Título/).fill("Issue ficticio de extremo a extremo");
  await page.getByRole("dialog").getByRole("button", { name: "Crear issue" }).click();
  await page.getByRole("link", { name: "Issue ficticio de extremo a extremo" }).click();

  await page.getByLabel("Comentario para la revisión").fill("Listo para revisar.");
  await page.getByRole("button", { name: "Pedir revisión" }).click();
  await page.getByRole("link", { name: /^Revisión [0-9a-f]{8}/ }).click();
  // Nobody approves their own issue.
  await expect(page.getByText("Creaste este issue, así que la decisión corresponde a otra persona.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Aprobar" })).toHaveCount(0);
});

test("workflow, review, approval and ready", async ({ page }) => {
  await signIn(page);
  await openProject(page);

  await openSection(page, "Workflows");
  await page.getByRole("button", { name: "Ejecutar workflow" }).click();
  await expect(page.getByRole("table", { name: /^Runs de/ }).getByText("Solicitado")).toBeVisible();

  await openSection(page, "Revisiones");
  await page.getByRole("row", { name: /Tu decisión/ }).getByRole("link").click();
  await expect(page.getByRole("heading", { level: 2, name: "Checks" })).toBeVisible();
  const ack = page.getByRole("checkbox", { name: /Apruebo aunque/ });
  const approve = page.getByRole("button", { name: "Aprobar" });
  await ack.check();
  await approve.click();
  await page.getByRole("link", { name: "Ir al issue para marcarlo como listo" }).click();
  await page.getByRole("button", { name: "Marcar como listo" }).click();
  await expect(page.getByText("El issue ya está listo.")).toBeVisible();
  await expect(page.getByRole("list", { name: "Historial del issue" }).getByText("Aprobó una revisión")).toBeVisible();
});

test("an expired session keeps the draft across the GitHub round trip", async ({ page }) => {
  await signIn(page);
  await openProject(page);
  await openSection(page, "Issues");
  await page.getByRole("button", { name: "Crear issue" }).first().click();
  await page.getByRole("dialog").getByLabel(/Título/).fill("Borrador que no se pierde");
  // The mock API forgets every session.
  await page.evaluate(async () => {
    const path = "/src/mocks/index.ts";
    const { mockState } = await import(/* @vite-ignore */ path);
    mockState().accessTokens.clear();
    mockState().refreshTokens.clear();
  });
  await page.getByRole("dialog").getByRole("button", { name: "Crear issue" }).click();
  await expect(page.getByText("Tu sesión expiró", { exact: false })).toBeVisible();
  await page.getByRole("button", { name: "Entrar con GitHub" }).click();
  await expect(page.getByRole("dialog").getByLabel(/Título/)).toHaveValue("Borrador que no se pierde");
  expect(await page.evaluate(() => sessionStorage.length)).toBe(0);
});
