import type {
  AuditEntry,
  Issue,
  IssueStatus,
  Me,
  Member,
  Origin,
  OrgWithRole,
  Project,
  Repo,
  Review,
  Service,
  Workflow,
  WorkflowRun,
} from "@/core/types";

/**
 * Fictional dataset for mock mode. Every name, login and email is invented
 * (example.test domain, "Acme Demo" org). Ids are UUIDv7-shaped and grow with
 * creation order, so keyset pages (id desc) behave like the real API.
 */

let seq = 0x1000;
/** Next id; always greater than the previous one. */
export function nextId(): string {
  seq += 1;
  const tail = seq.toString(16).padStart(12, "0");
  return `01938a00-0000-7000-8000-${tail}`;
}

const DAY = 24 * 3600 * 1000;
const BASE = Date.UTC(2026, 10, 1, 9, 0, 0);
const at = (days: number, minutes = 0): string => new Date(BASE + days * DAY + minutes * 60_000).toISOString();

export interface MockDb {
  me: Me;
  members: Member[];
  orgs: OrgWithRole[];
  projects: Project[];
  repos: Repo[];
  issues: Issue[];
  reviews: Review[];
  workflows: Workflow[];
  runs: WorkflowRun[];
  services: Service[];
  audit: AuditEntry[];
}

const ISSUE_TITLES = [
  "Ajustar el formulario de alta de clientes ficticios",
  "Corregir el orden de la tabla de pedidos de prueba",
  "Añadir filtro por estado en el panel demo",
  "Revisar textos del correo de bienvenida de ejemplo",
  "Separar el módulo de facturas simuladas",
  "Migrar la ruta /demo/reportes a la nueva API",
  "Mejorar el mensaje de error al subir un archivo de prueba",
  "Cachear la lista de productos inventados",
  "Documentar el endpoint de inventario ficticio",
  "Actualizar dependencias del repo demo",
];

const ORIGINS: Origin[] = ["api", "zed", "mcp", "agent"];
const STATUSES: IssueStatus[] = ["open", "open", "in_review", "ready", "closed"];

export function createMockDb(): MockDb {
  seq = 0x1000;
  const me: Me = {
    id: nextId(),
    githubLogin: "demo-dev",
    email: "demo.dev@example.test",
    name: "Dev de Prueba",
    createdAt: at(-60),
  };
  const teammate = { id: nextId(), githubLogin: "demo-reviewer" };
  const viewer = { id: nextId(), githubLogin: "demo-viewer" };

  const orgId = nextId();
  const orgs: OrgWithRole[] = [
    { id: orgId, name: "Acme Demo", slug: "acme-demo", ownerUserId: me.id, plan: "free", createdAt: at(-59), role: "owner" },
  ];
  const members: Member[] = [
    { id: me.id, githubLogin: me.githubLogin, role: "owner", createdAt: at(-59) },
    { id: teammate.id, githubLogin: teammate.githubLogin, role: "reviewer", createdAt: at(-50) },
    { id: viewer.id, githubLogin: viewer.githubLogin, role: "viewer", createdAt: at(-40) },
  ];

  const projects: Project[] = [
    {
      id: nextId(),
      organizationId: orgId,
      name: "Tienda Demo",
      description: "Proyecto ficticio para probar la interfaz.",
      createdByUserId: me.id,
      createdAt: at(-58),
      updatedAt: at(-2),
    },
    {
      id: nextId(),
      organizationId: orgId,
      name: "Panel Interno de Ejemplo",
      description: "Segundo proyecto ficticio.",
      createdByUserId: me.id,
      createdAt: at(-30),
      updatedAt: at(-1),
    },
  ];
  const [p1, p2] = projects as [Project, Project];

  const repo = (projectId: string, name: string, n: number): Repo => ({
    id: nextId(),
    projectId,
    provider: "github",
    owner: "acme-demo",
    name,
    providerRepoId: 900000 + n,
    installationId: 4242,
    defaultBranch: "main",
    createdAt: at(-57 + n),
  });
  const repos: Repo[] = [repo(p1.id, "tienda-web", 1), repo(p1.id, "tienda-api", 2), repo(p2.id, "panel-app", 3)];

  const issues: Issue[] = [];
  for (let i = 0; i < 30; i++) {
    const r = repos[i % repos.length] as Repo;
    const status = STATUSES[i % STATUSES.length] as IssueStatus;
    issues.push({
      id: nextId(),
      organizationId: orgId,
      projectId: r.projectId,
      repoId: i % 7 === 6 ? null : r.id,
      title: `${ISSUE_TITLES[i % ISSUE_TITLES.length]} (#${i + 1})`,
      body: "Descripción ficticia generada para el modo mock.",
      status,
      assigneeUserId: i % 3 === 0 ? me.id : i % 3 === 1 ? teammate.id : null,
      createdByUserId: i % 4 === 0 ? teammate.id : me.id,
      origin: ORIGINS[i % ORIGINS.length] as Origin,
      providerIssueNumber: i % 5 === 0 ? null : 100 + i,
      syncStatus: i % 5 === 0 ? "not_linked" : i % 11 === 0 ? "failed" : "synced",
      createdAt: at(-29 + i),
      updatedAt: at(-29 + i, 30),
    });
  }

  const inReview = issues.filter((i) => i.status === "in_review");
  const reviews: Review[] = [
    {
      id: nextId(),
      organizationId: orgId,
      projectId: (inReview[0] as Issue).projectId,
      issueId: (inReview[0] as Issue).id,
      requestedByUserId: me.id,
      reviewerUserId: teammate.id,
      decision: "pending",
      comment: "Listo para revisar (texto ficticio).",
      origin: "api",
      createdAt: at(-3),
      decidedAt: null,
    },
    // Created by someone else and without a designated reviewer: demo-dev can decide it.
    {
      id: nextId(),
      organizationId: orgId,
      projectId: (inReview[2] as Issue).projectId,
      issueId: (inReview[2] as Issue).id,
      requestedByUserId: teammate.id,
      reviewerUserId: null,
      decision: "pending",
      comment: "Cambios ficticios listos para decidir.",
      origin: "zed",
      createdAt: at(-2),
      decidedAt: null,
    },
    {
      id: nextId(),
      organizationId: orgId,
      projectId: (inReview[1] as Issue).projectId,
      issueId: (inReview[1] as Issue).id,
      requestedByUserId: teammate.id,
      reviewerUserId: null,
      decision: "pending",
      comment: "",
      origin: "agent",
      createdAt: at(-1),
      decidedAt: null,
    },
  ];

  const workflows: Workflow[] = repos.map((r, n) => ({
    id: nextId(),
    organizationId: orgId,
    projectId: r.projectId,
    repoId: r.id,
    providerWorkflowId: 7000 + n,
    name: n === 1 ? "Tests" : "CI",
    path: n === 1 ? ".github/workflows/tests.yml" : ".github/workflows/ci.yml",
    state: "active",
    createdAt: at(-50 + n),
    updatedAt: at(-5),
  }));

  const runs: WorkflowRun[] = [];
  workflows.forEach((w, n) => {
    for (let k = 0; k < 4; k++) {
      const done = k < 3;
      const startedAt = at(-6 + k, n * 10);
      const durationMs = done ? 45_000 + k * 61_000 + n * 7_000 : null;
      runs.push({
        id: nextId(),
        organizationId: orgId,
        workflowId: w.id,
        providerRunId: 5_000_000 + n * 10 + k,
        status: done ? "completed" : "in_progress",
        conclusion: done ? (k === 1 ? "failure" : "success") : null,
        startedAt,
        completedAt: done ? new Date(Date.parse(startedAt) + (durationMs ?? 0)).toISOString() : null,
        durationMs,
        triggeredByUserId: k === 2 ? null : me.id,
        origin: k === 2 ? "webhook" : (ORIGINS[k] as Origin),
        createdAt: startedAt,
        updatedAt: startedAt,
      });
    }
  });

  const services: Service[] = [
    {
      id: nextId(),
      organizationId: orgId,
      projectId: p1.id,
      kind: "github",
      status: "active",
      scopes: ["repo:read", "issues:write", "workflows:read"],
      health: { status: "healthy", lastCheckedAt: at(-1) },
      connectedByUserId: me.id,
      createdAt: at(-55),
      updatedAt: at(-1),
      disconnectedAt: null,
    },
    {
      id: nextId(),
      organizationId: orgId,
      projectId: p1.id,
      kind: "email",
      status: "failing",
      scopes: ["mail:send"],
      health: { status: "unhealthy", lastCheckedAt: at(-2) },
      connectedByUserId: me.id,
      createdAt: at(-20),
      updatedAt: at(-2),
      disconnectedAt: null,
    },
    {
      id: nextId(),
      organizationId: orgId,
      projectId: p2.id,
      kind: "storage",
      status: "pending",
      scopes: ["objects:read", "objects:write"],
      health: { status: "unknown", lastCheckedAt: null },
      connectedByUserId: teammate.id,
      createdAt: at(-4),
      updatedAt: at(-4),
      disconnectedAt: null,
    },
  ];

  const audit: AuditEntry[] = [];
  const auditOf = (
    action: string,
    targetType: string,
    targetId: string,
    projectId: string | null,
    surface: string,
    days: number,
    metadata: AuditEntry["metadata"] = {},
  ): AuditEntry => ({
    id: nextId(),
    organizationId: orgId,
    projectId,
    actorKind: surface === "mcp" ? "mcp" : "user",
    actorUserId: me.id,
    mcpTokenId: null,
    surface,
    action,
    targetType,
    targetId,
    metadata,
    requestId: `req-mock-${audit.length + 1}`,
    createdAt: at(days),
  });
  audit.push(auditOf("project.created", "project", p1.id, p1.id, "api", -58));
  audit.push(auditOf("repo.connected", "repo", (repos[0] as Repo).id, p1.id, "api", -56));
  for (const i of issues.slice(-8)) audit.push(auditOf("issue.created", "issue", i.id, i.projectId, i.origin, -8));
  for (const r of reviews) {
    audit.push(auditOf("review.requested", "review", r.id, r.projectId, r.origin, -3, { issueId: r.issueId, origin: r.origin }));
  }

  return { me, members, orgs, projects, repos, issues, reviews, workflows, runs, services, audit };
}
