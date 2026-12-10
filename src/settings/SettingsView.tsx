import { Fragment } from "preact";
import { activeOrg, ROLE_LABELS, useCan, useSession, type Member, type Role } from "@/core";
import { Button, EmptyState, Panel, Table, type TableColumn } from "@/design-system";
import { formatDate, useDocumentTitle } from "@/shared";
import { Loading, LoadMore, QueryError, roleNeeded, ViewHeader } from "@/shared/view";
import { useMembers } from "@/settings/api";
import { AddMemberForm } from "@/settings/components/AddMemberForm";
import { ProjectAccessForm } from "@/settings/components/ProjectAccessForm";

/** What each role does today, from core/permissions.ts. */
const ROLES: { role: Role; text: string }[] = [
  { role: "owner", text: "Gestiona la organización, los proyectos y los servicios, y ve el registro de auditoría." },
  { role: "developer", text: "Crea issues, conecta repositorios, ejecuta workflows y pide revisiones." },
  { role: "reviewer", text: "Pide revisiones y las decide en la puerta de merge." },
  { role: "viewer", text: "Solo lectura en los proyectos a los que tiene acceso." },
];

/** `/settings`: organization, members, roles and session. */
export function SettingsView(_props: { path?: string }) {
  useDocumentTitle("Ajustes");
  const org = activeOrg.value;
  return (
    <section class="vw" aria-labelledby="view-title">
      <ViewHeader title="Ajustes" />
      {org ? (
        <>
          <Panel as="section" class="vw-section" aria-labelledby="org-title">
            <h2 id="org-title">Organización</h2>
            <dl class="vw-meta">
              <dt>Nombre</dt>
              <dd>{org.name}</dd>
              <dt>Identificador</dt>
              <dd class="ds-mono">{org.slug}</dd>
              <dt>Plan</dt>
              <dd class="ds-mono">{org.plan}</dd>
              <dt>Tu rol</dt>
              <dd>{ROLE_LABELS[org.role]}</dd>
              <dt>Creada</dt>
              <dd>
                <time dateTime={org.createdAt}>{formatDate(org.createdAt)}</time>
              </dd>
            </dl>
          </Panel>
          <Members key={org.id} />
        </>
      ) : (
        <EmptyState
          message="Aún no perteneces a ninguna organización."
          action={
            <Button variant="primary" href="/onboarding">
              Crear organización
            </Button>
          }
        />
      )}
      <Panel as="section" class="vw-section" aria-labelledby="roles-title">
        <h2 id="roles-title">Roles</h2>
        <dl class="vw-meta">
          {ROLES.map(({ role, text }) => (
            <Fragment key={role}>
              <dt>{ROLE_LABELS[role]}</dt>
              <dd>{text}</dd>
            </Fragment>
          ))}
        </dl>
      </Panel>
      <Session />
    </section>
  );
}

const columns: TableColumn<Member>[] = [
  { key: "githubLogin", header: "Miembro", rowHeader: true },
  { key: "role", header: "Rol", render: (m) => ROLE_LABELS[m.role] },
  { key: "createdAt", header: "Desde", render: (m) => <time dateTime={m.createdAt}>{formatDate(m.createdAt)}</time> },
];

function Members() {
  const members = useMembers();
  const canManage = useCan("org:manage");
  return (
    <Panel as="section" class="vw-section" aria-labelledby="members-title">
      <h2 id="members-title">Miembros</h2>
      {members.status === "loading" ? (
        <Loading text="Cargando miembros…" rows={3} />
      ) : members.status === "error" && members.error ? (
        <QueryError headingLevel={3} error={members.error} permission="org:read" what="los miembros" onRetry={members.refetch} />
      ) : members.items.length === 0 ? (
        <p class="ds-muted">La organización no tiene miembros visibles.</p>
      ) : (
        <>
          <Table caption="Miembros de la organización" captionHidden columns={columns} rows={members.items} getRowKey={(m) => m.id} />
          <LoadMore list={members} what="más miembros" />
        </>
      )}
      {canManage ? (
        // Keyed: without it Preact matches this fragment with the list above
        // when it loads, and remounts the form someone may be typing in.
        <Fragment key="forms">
          <AddMemberForm />
          <ProjectAccessForm members={members.items} />
        </Fragment>
      ) : (
        <p class="vw-hint">Añadir miembros y dar acceso a proyectos requiere rol {roleNeeded("org:manage")}.</p>
      )}
    </Panel>
  );
}

function Session() {
  const { me, logout } = useSession();
  return (
    <Panel as="section" class="vw-section" aria-labelledby="session-title">
      <h2 id="session-title">Sesión</h2>
      <p>
        {me ? (
          <>
            Entraste como <strong>{me.githubLogin}</strong>.{" "}
          </>
        ) : null}
        La sesión vive en la memoria de esta pestaña: recargar la página la termina.
      </p>
      <div>
        <Button variant="secondary" onClick={() => void logout()}>
          Cerrar sesión
        </Button>
      </div>
    </Panel>
  );
}
