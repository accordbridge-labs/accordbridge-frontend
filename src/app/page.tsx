"use client";
import { AccountId } from "@/components/account-id";
import { WorkReview } from "@/components/work-review";
import { ConnectionCheck } from "@/components/connection-check";
import { TestnetEscrow } from "@/components/testnet-escrow";
import { DashboardOverview } from "@/components/dashboard-overview";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  ClipboardList,
  FileText,
  FolderKanban,
  History,
  Link2,
  LogOut,
  Plus,
  ShieldCheck,
  Wallet,
} from "lucide-react";
import {
  AgreementEditor,
  AgreementSummary,
} from "@/components/agreement-editor";
import { Agreement, emptyAgreement, total } from "@/lib/agreement";
import {
  Account,
  api,
  ApiError,
  Project,
  ProjectSummary,
  serviceUnavailable,
} from "@/lib/api";

type Editor = { agreement: Agreement; baseVersion: number; revision: number };

export default function Workspace() {
  const [user, setUser] = useState<Account | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const running = useRef(false);
  const [error, setError] = useState("");
  const [unavailable, setUnavailable] = useState(false);
  const [notice, setNotice] = useState("");
  const [refreshWarning, setRefreshWarning] = useState("");
  const [register, setRegister] = useState(false);
  const [activeSection, setActiveSection] = useState("");
  const [projects, setProjects] = useState<ProjectSummary[]>([]);
  const [project, setProject] = useState<Project | null>(null);
  const [editor, setEditor] = useState<Editor | null>(null);
  const [creating, setCreating] = useState(false);

  function fail(cause: unknown) {
    setUnavailable(serviceUnavailable(cause));
    setError(
      cause instanceof Error
        ? cause.message
        : "Something went wrong. Please try again.",
    );
    if (cause instanceof ApiError && cause.status === 401) {
      setUser(null);
      setProjects([]);
      setProject(null);
      setEditor(null);
    }
  }
  async function refreshList() {
    const data = await api<{ projects: ProjectSummary[] }>("/projects");
    setProjects(data.projects);
  }
  async function loadProject(id: string, preserveEdits = false) {
    const data = await api<Project>(`/projects/${id}`);
    setProject(data);
    setActiveSection("");
    if (!preserveEdits) {
      setEditor(null);
      setCreating(false);
    }
    window.history.replaceState(
      null,
      "",
      `/?project=${encodeURIComponent(id)}`,
    );
    return data;
  }
  async function recoverWorkspace() {
    // Reads only. No mutations are repeated after a timeout.
    try {
      const account = await api<{ user: Account }>("/auth/me");
      const list = await api<{ projects: ProjectSummary[] }>("/projects");
      setUser(account.user);
      setProjects(list.projects);
      const selected =
        project?.id ??
        new URLSearchParams(window.location.search).get("project");
      if (selected) await loadProject(selected, true);
      setUnavailable(false);
      setError("");
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 401) {
        setUser(null);
        setUnavailable(false);
        setError("");
        return;
      }
      throw cause;
    }
  }
  async function run(action: () => Promise<void>) {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    setError("");
    setUnavailable(false);
    setNotice("");
    try {
      await action();
    } catch (cause) {
      fail(cause);
    } finally {
      running.current = false;
      setBusy(false);
    }
  }
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const account = await api<{ user: Account }>("/auth/me");
        const list = await api<{ projects: ProjectSummary[] }>("/projects");
        if (!active) return;
        setUser(account.user);
        setProjects(list.projects);
        const selected = new URLSearchParams(window.location.search).get(
          "project",
        );
        if (selected) {
          const current = await api<Project>(
            `/projects/${encodeURIComponent(selected)}`,
          );
          if (active) setProject(current);
        }
      } catch (cause) {
        if (active && !(cause instanceof ApiError && cause.status === 401)) {
          setUnavailable(serviceUnavailable(cause));
          setError(
            cause instanceof Error
              ? cause.message
              : "Unable to load the workspace.",
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  async function authenticate(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    await run(async () => {
      const payload = {
        email: values.get("email"),
        password: values.get("password"),
        ...(register ? { name: values.get("name") } : {}),
      };
      const account = await api<{ user: Account }>(
        register ? "/auth/register" : "/auth/login",
        "POST",
        payload,
      );
      setUser(account.user);
      await refreshList();
      const selected = new URLSearchParams(window.location.search).get(
        "project",
      );
      if (selected) await loadProject(selected);
    });
  }
  async function refreshSavedProject(id: string) {
    setRefreshWarning("");
    try {
      await loadProject(id);
      await refreshList();
    } catch {
      setRefreshWarning(
        "Saved state could not be reloaded. The confirmed save or publication still succeeded.",
      );
    }
  }
  async function reloadSavedProject() {
    if (!project || running.current) return;
    running.current = true;
    setBusy(true);
    try {
      await refreshSavedProject(project.id);
    } finally {
      running.current = false;
      setBusy(false);
    }
  }
  async function saveDraft(publish: boolean) {
    if (!project || !editor) return;
    await run(async () => {
      setRefreshWarning("");
      const saved = await api<{ revision: number }>(
        `/projects/${project.id}/draft`,
        "PUT",
        {
          agreement: editor.agreement,
          expectedVersion: editor.baseVersion,
          expectedRevision: editor.revision,
        },
      );
      setEditor({ ...editor, revision: saved.revision });
      setNotice("Draft saved to your account.");
      if (publish) {
        try {
          await api(`/projects/${project.id}/publish`, "POST", {
            expectedVersion: editor.baseVersion,
            expectedRevision: saved.revision,
          });
        } catch (cause) {
          // The save was confirmed independently of the publication attempt.
          fail(cause);
          setError(
            `Draft saved. Publication was not confirmed. ${cause instanceof Error ? cause.message : "Reload saved state before trying again."}`,
          );
          return;
        }
        setNotice(
          "New version published. Both participants must accept this version.",
        );
      }
      // A published editor must not be submitted again. For a saved draft,
      // retain the confirmed revision until its replacement read succeeds.
      if (publish) {
        setEditor(null);
        setCreating(false);
      }
      await refreshSavedProject(project.id);
    });
  }
  const current = project?.versions.find(
    (item) => item.version === project.currentVersion,
  );
  const accepted = current?.acceptances.some(
    (item) => item.userId === user?.id,
  );
  const bothAccepted = current?.acceptances.length === 2;
  const projectNavClass = (section: string) =>
    `nav-item project-section-link ${activeSection === section ? "section-active" : ""}`;
  const projectNavCurrent = (section: string) =>
    activeSection === section ? "location" : undefined;
  useEffect(() => {
    const syncActiveSection = () =>
      setActiveSection(window.location.hash.slice(1));
    syncActiveSection();
    window.addEventListener("hashchange", syncActiveSection);
    return () => window.removeEventListener("hashchange", syncActiveSection);
  }, []);
  useEffect(() => {
    if (!creating) return;
    const frame = window.requestAnimationFrame(() => {
      document
        .querySelector<HTMLInputElement>("#project-creation input[name='title']")
        ?.focus();
    });
    return () => window.cancelAnimationFrame(frame);
  }, [creating]);
  return (
    <div className="app-shell saved-workspace">
      <a className="skip-link" href="#main">
        Skip to workspace
      </a>
      <aside className="sidebar">
        <Link href="/" className="brand">
          <span className="brand-symbol">
            <Link2 size={23} />
          </span>
          accordbridge.
        </Link>
        <div className="workspace-label">
          WORKSPACE
          <span>
            {user ? `${projects.length} saved projects` : "Accounts & agreements"}
          </span>
        </div>
        <nav aria-label="Workspace navigation">
          <button
            className={`nav-item all-projects-link ${!project ? "active" : ""}`}
            aria-current={!project ? "page" : undefined}
            disabled={busy}
            onClick={() => {
              setProject(null);
              setEditor(null);
              setCreating(false);
              setActiveSection("");
              window.history.replaceState(null, "", "/");
              window.scrollTo({ top: 0, behavior: "smooth" });
            }}
          >
            {project ? <ArrowLeft size={18} /> : <FolderKanban size={18} />}
            {project ? "All projects" : "Projects"}
          </button>
          {project && (
            <>
              <p className="nav-section-label">CURRENT PROJECT</p>
              <a
                className={projectNavClass("project-overview")}
                href="#project-overview"
                aria-current={projectNavCurrent("project-overview")}
                onClick={() => setActiveSection("project-overview")}
              >
                <FolderKanban size={18} /> Overview
              </a>
              <a
                className={projectNavClass("agreement")}
                href="#agreement"
                aria-current={projectNavCurrent("agreement")}
                onClick={() => setActiveSection("agreement")}
              >
                <FileText size={18} /> Agreement
              </a>
              {current && (
                <>
                  <a
                    className={projectNavClass("deliverables")}
                    href="#deliverables"
                    aria-current={projectNavCurrent("deliverables")}
                    onClick={() => setActiveSection("deliverables")}
                  >
                    <ClipboardList size={18} /> Deliverables & review
                  </a>
                  <a
                    className={projectNavClass("escrow")}
                    href="#escrow"
                    aria-current={projectNavCurrent("escrow")}
                    onClick={() => setActiveSection("escrow")}
                  >
                    <Wallet size={18} /> Testnet escrow
                  </a>
                </>
              )}
              {project.versions.length > 1 && (
                <a
                  className={projectNavClass("history")}
                  href="#history"
                  aria-current={projectNavCurrent("history")}
                  onClick={() => setActiveSection("history")}
                >
                  <History size={18} /> Version history
                </a>
              )}
            </>
          )}
          {!project && user && (
            <a className="nav-item partner-account-link" href="#partner-connection">
              <Link2 size={17} /> Partner account ID
            </a>
          )}
          <Link className="nav-item payment-demo-link" href="/demo">
            <ArrowRight size={17} /> Payment demo
          </Link>
        </nav>
        <div className="sidebar-bottom">
          <div className="trust-note">
            <ShieldCheck size={23} />
            <strong>Clear terms. Shared progress.</strong>
            <p>ABUSD is a testnet token with no monetary value.</p>
          </div>
        </div>
      </aside>
      <div className="main-shell">
        <header className="topbar">
          <div className="breadcrumbs">
            <span>Workspace</span> /{" "}
            <strong>{project ? "Project" : "Projects"}</strong>
          </div>
          <div className="topbar-actions">
            <span className="network">
              <span aria-hidden="true" /> Testnet · sample tokens
            </span>
            {user && (
              <div className="button-row">
                <span className="account-name">{user.name}</span>
                <button
                  className="secondary"
                  disabled={busy}
                  onClick={() =>
                    run(async () => {
                      await api("/auth/logout", "POST");
                      setUser(null);
                      setProjects([]);
                      setProject(null);
                      setEditor(null);
                      setCreating(false);
                      setActiveSection("");
                      window.history.replaceState(null, "", "/");
                    })
                  }
                >
                  <LogOut size={14} />
                  Sign out
                </button>
              </div>
            )}
          </div>
        </header>
        <div className="demo-bar">
          <div>
            <span className="demo-tag">TESTNET</span>
            <strong>Development workspace</strong>
          </div>
          <span>
            Agreements are saved to your account · tokens have no monetary value
          </span>
        </div>
        <main id="main">
          {busy && (
            <p className="small" role="status" aria-live="polite">
              Processing your request…
            </p>
          )}
          {error && (
            <div className="workspace-error" role="alert">
              <p>{error}</p>
              {(editor || creating) && (
                <p>
                  Your entered data remains on this page. Check existing records
                  before repeating any submission with an uncertain outcome.
                </p>
              )}
              {unavailable && (
                <ConnectionCheck onRecovered={recoverWorkspace} />
              )}
              {project && !unavailable && (
                <button
                  className="secondary"
                  disabled={busy}
                  onClick={() =>
                    run(async () => {
                      await loadProject(project.id);
                      await refreshList();
                    })
                  }
                >
                  Reload project · discard unsaved edits
                </button>
              )}
            </div>
          )}
          {refreshWarning && (
            <div className="workspace-error" role="alert">
              <p>{refreshWarning}</p>
              <button
                className="secondary"
                disabled={busy}
                onClick={reloadSavedProject}
              >
                Reload saved state
              </button>
            </div>
          )}
          {notice && (
            <p className="workspace-notice" role="status">
              {notice}
            </p>
          )}
          {loading ? (
            <p role="status">Loading your workspace…</p>
          ) : !user ? (
            <section className="panel auth-card">
              <span className="eyebrow">WELCOME TO ACCORDBRIDGE</span>
              <h1>
                {register ? "Create your account." : "Your work, in one place."}
              </h1>
              <p>
                Sign in to save agreements and work with your project partner.
              </p>
              <form onSubmit={authenticate}>
                <fieldset disabled={busy}>
                  {register && (
                    <label>
                      Your name
                      <input
                        name="name"
                        required
                        maxLength={100}
                        autoComplete="name"
                      />
                    </label>
                  )}
                  <label>
                    Email
                    <input
                      name="email"
                      type="email"
                      required
                      maxLength={254}
                      autoComplete="email"
                    />
                  </label>
                  <label>
                    Password
                    <input
                      name="password"
                      type="password"
                      required
                      minLength={12}
                      maxLength={128}
                      autoComplete={
                        register ? "new-password" : "current-password"
                      }
                    />
                  </label>
                  <p className="small">
                    Use at least 12 characters. Email verification and password
                    recovery are not available in this development version.
                  </p>
                  <button className="primary">
                    {busy
                      ? "Please wait…"
                      : register
                        ? "Create account"
                        : "Sign in"}{" "}
                    <ArrowRight size={16} />
                  </button>
                </fieldset>
              </form>
              <button
                className="text-button"
                disabled={busy}
                onClick={() => {
                  setRegister(!register);
                  setError("");
                }}
              >
                {register
                  ? "Already have an account? Sign in"
                  : "New here? Create an account"}
              </button>
            </section>
          ) : (
            <>
              {!project && (
                <>
                  <div className="page-heading" id="overview">
                    <div>
                      <span className="eyebrow">
                        SHARED PROJECT WORKSPACE
                      </span>
                      <h1>Your projects, {user.name}.</h1>
                      <p>
                        Open an agreement, follow delivery, and keep each
                        milestone in context.
                      </p>
                    </div>
                    <button
                      className="primary"
                      disabled={busy}
                      onClick={() => setCreating(true)}
                    >
                      <Plus size={16} />
                      New project
                    </button>
                  </div>
                  {projects.length === 0 && (
                    <DashboardOverview
                      name={user.name}
                      role="partner"
                      stage="agree"
                    />
                  )}
                  <section
                    className="panel account-card"
                    id="partner-connection"
                  >
                    <div className="section-heading">
                      <div>
                        <span className="eyebrow">PARTNER CONNECTION</span>
                        <h2>Connect with your project partner</h2>
                      </div>
                      <Link2 size={18} aria-hidden="true" />
                    </div>
                    <p>
                      Ask your partner to create an account and share their
                      account ID. You choose their ID when creating a project;
                      no invitation email is sent.
                    </p>
                    <AccountId key={user.id} id={user.id} />
                  </section>
                  {creating && (
                    <section
                      className="panel auth-card create-project"
                      id="project-creation"
                    >
                      <h2>Create a shared project</h2>
                      <form
                        onSubmit={(event) => {
                          event.preventDefault();
                          const data = new FormData(event.currentTarget);
                          run(async () => {
                            const agreement = {
                              ...emptyAgreement(),
                              title: String(data.get("title")),
                            };
                            const result = await api<{ id: string }>(
                              "/projects",
                              "POST",
                              {
                                counterpartyId: data.get("counterparty"),
                                role: data.get("role"),
                                agreement,
                              },
                            );
                            const created = await loadProject(result.id);
                            setEditor(created.draft);
                            await refreshList();
                            window.scrollTo({ top: 0, behavior: "smooth" });
                          });
                        }}
                      >
                        <fieldset disabled={busy}>
                          <label>
                            Project title
                            <input name="title" required maxLength={100} />
                          </label>
                          <label>
                            Counterparty account ID
                            <input
                              name="counterparty"
                              required
                              placeholder="Account ID shared by your partner"
                            />
                          </label>
                          <label>
                            Your role in this project
                            <select name="role">
                              <option value="client">
                                Client · I commission the work
                              </option>
                              <option value="freelancer">
                                Freelancer · I deliver the work
                              </option>
                            </select>
                          </label>
                          <p className="small">
                            Both participants can view published agreements.
                            Unpublished drafts are private to their author.
                            Participant roles are fixed when the project is
                            created.
                          </p>
                          <div className="button-row">
                            <button className="primary">
                              Create project & edit agreement
                            </button>
                            <button
                              className="secondary"
                              type="button"
                              onClick={() => setCreating(false)}
                            >
                              Cancel
                            </button>
                          </div>
                        </fieldset>
                      </form>
                    </section>
                  )}
                  <section className="panel project-list" id="projects">
                    <div className="section-heading">
                      <h2>
                        Your projects{" "}
                        <span className="tiny-pill">{projects.length}</span>
                      </h2>
                      <button
                        className="text-button"
                        disabled={busy}
                        onClick={() => run(refreshList)}
                      >
                        Refresh list
                      </button>
                    </div>
                    {projects.length === 0 ? (
                      <div className="empty-state">
                        <FolderKanban size={32} />
                        <h3>A clear agreement starts here.</h3>
                        <p>
                          Create a project with a registered partner to begin.
                        </p>
                      </div>
                    ) : (
                      projects.map((item) => (
                        <button
                          className="project-row"
                          key={item.id}
                          disabled={busy}
                          onClick={() =>
                            run(async () => {
                              await loadProject(item.id);
                              window.scrollTo({ top: 0, behavior: "smooth" });
                            })
                          }
                        >
                          <span className="project-name">
                            <strong>
                              {item.title ||
                                item.draftTitle ||
                                "Unpublished project"}
                            </strong>
                            <span>
                              {item.clientName} & {item.freelancerName} · You
                              are the {item.role}
                            </span>
                          </span>
                          <span className="badge">
                            {item.currentVersion
                              ? `Agreement v${item.currentVersion}`
                              : "Draft"}
                          </span>
                          <ArrowRight size={17} />
                        </button>
                      ))
                    )}
                  </section>
                </>
              )}
              {project && (
                <>
                  <div className="page-heading" id="project-overview">
                    <div>
                      <span className="eyebrow">
                        {project.client.name} × {project.freelancer.name}
                      </span>
                      <h1>
                        {current?.agreement.title ||
                          project.draft?.agreement.title ||
                          "Project agreement"}
                      </h1>
                      <p>
                        {project.role === "client"
                          ? "You are the client. Review terms, work, and milestone funding below."
                          : "You are the freelancer. Review terms, share delivery, and track settlement below."}
                      </p>
                    </div>
                    <button
                      className="secondary"
                      disabled={busy}
                      onClick={() =>
                        run(async () => {
                          await loadProject(project.id, true);
                        })
                      }
                    >
                      Refresh project
                    </button>
                  </div>
                  {!editor && (
                    <section className="panel agreement-review" id="agreement">
                      <div className="section-heading">
                        <h2>
                          {current
                            ? `Agreement v${current.version}`
                            : "No published agreement yet"}
                        </h2>
                        <span className="badge">
                          {project.fundingStarted
                            ? "Terms locked"
                            : bothAccepted
                              ? "Accepted by both"
                              : current
                                ? "Awaiting acceptance"
                                : "Draft"}
                        </span>
                      </div>
                      {current && (
                        <>
                          <AgreementSummary
                            agreement={current.agreement}
                            context="testnet"
                          />
                          <p className="agreement-total">
                            Total:{" "}
                            <strong>
                              {total(current.agreement).toLocaleString("en-US")}{" "}
                              nominal units
                            </strong>
                          </p>
                          <div className="acceptances">
                            {[project.client, project.freelancer].map(
                              (person) => (
                                <span key={person.id}>
                                  {person.name}:{" "}
                                  {current.acceptances.some(
                                    (item) => item.userId === person.id,
                                  )
                                    ? "Accepted"
                                    : "Awaiting acceptance"}{" "}
                                  v{current.version}
                                </span>
                              ),
                            )}
                          </div>
                        </>
                      )}
                      <div className="button-row">
                        {current && !project.fundingStarted && (
                          <button
                            className="primary"
                            disabled={busy || accepted}
                            onClick={() =>
                              run(async () => {
                                await api(
                                  `/projects/${project.id}/accept`,
                                  "POST",
                                  { version: current.version },
                                );
                                await loadProject(project.id);
                                setNotice(
                                  "Your acceptance has been saved for this version.",
                                );
                              })
                            }
                          >
                            {accepted
                              ? "Your acceptance is saved"
                              : `Accept agreement v${current.version}`}
                          </button>
                        )}
                        {!project.fundingStarted && (
                          <button
                            className="secondary"
                            disabled={busy}
                            onClick={() =>
                              setEditor(
                                project.draft ?? {
                                  agreement: current
                                    ? structuredClone(current.agreement)
                                    : emptyAgreement(),
                                  baseVersion: project.currentVersion,
                                  revision: 0,
                                },
                              )
                            }
                          >
                            {project.draft
                              ? "Resume my saved draft"
                              : current
                                ? "Propose changes"
                                : "Write an agreement"}
                          </button>
                        )}
                      </div>
                      {bothAccepted && (
                        <p className="policy-note">
                          Both participants accepted these development terms.
                          Acceptance alone does not fund the milestone. Use the
                          testnet escrow section to verify wallets and authorize
                          test-token transactions.
                        </p>
                      )}
                      {project.fundingStarted && (
                        <p className="policy-note">
                          Escrow preparation has locked this agreement. Check
                          the testnet panel for verified funding status.
                        </p>
                      )}
                      {!current && (
                        <p className="small">
                          Drafts are visible only to their author. Publish a
                          version so your partner can review it.
                        </p>
                      )}
                    </section>
                  )}
                  {editor && (
                    <>
                      <div className="editor-toolbar">
                        <span className="small">
                          Editing against version {editor.baseVersion} ·{" "}
                          {editor.revision
                            ? "A saved draft exists"
                            : "Not saved yet"}
                        </span>
                        <button
                          className="secondary"
                          disabled={busy}
                          onClick={() => setEditor(null)}
                        >
                          Close · discard unsaved edits
                        </button>
                      </div>
                      {editor.baseVersion !== project.currentVersion && (
                        <p className="workspace-error">
                          This draft predates the current agreement. Review the
                          latest version before starting a fresh proposal.
                          <button
                            className="secondary"
                            disabled={busy}
                            onClick={() =>
                              setEditor({
                                agreement: structuredClone(current!.agreement),
                                baseVersion: project.currentVersion,
                                revision: editor.revision,
                              })
                            }
                          >
                            Use latest terms · replace editor contents
                          </button>
                        </p>
                      )}
                      <fieldset
                        className="editor-shell"
                        id="agreement"
                        disabled={busy}
                      >
                        <AgreementEditor
                          draft={editor.agreement}
                          onChange={(agreement) =>
                            setEditor({ ...editor, agreement })
                          }
                          onSave={() => saveDraft(false)}
                          onPublish={() => saveDraft(true)}
                          creating={false}
                          context="testnet"
                          participants={`${project.client.name} is the client; ${project.freelancer.name} is the freelancer.`}
                        />
                      </fieldset>
                    </>
                  )}
                  {current && (
                    <WorkReview
                      key={`work-${project.id}`}
                      project={project}
                      onChange={() => loadProject(project.id, true)}
                    />
                  )}
                  {current && (
                    <div id="escrow">
                      <TestnetEscrow
                        key={project.id}
                        project={project}
                        userId={user.id}
                        onChange={() => loadProject(project.id)}
                      />
                    </div>
                  )}
                  {project.versions.length > 1 && (
                    <section className="panel agreement-review" id="history">
                      <h2>Previous versions</h2>
                      {project.versions
                        .filter(
                          (item) => item.version !== project.currentVersion,
                        )
                        .map((item) => (
                          <details key={item.version}>
                            <summary>
                              Agreement v{item.version} · superseded
                            </summary>
                            <AgreementSummary
                              agreement={item.agreement}
                              context="testnet"
                            />
                            <p className="small">
                              {item.acceptances.length} recorded acceptance(s).
                              These do not apply to the current version.
                            </p>
                          </details>
                        ))}
                    </section>
                  )}
                </>
              )}
            </>
          )}
          <footer>
            <span>AccordBridge Labs · Development workspace</span>
            <span>Saved agreements · no mainnet payments</span>
          </footer>
        </main>
      </div>
    </div>
  );
}
