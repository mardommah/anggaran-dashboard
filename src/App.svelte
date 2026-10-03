<script lang="ts">
  import Dashboard from "./components/Dashboard.svelte";
  import Applications from "./components/Applications.svelte";
  import ProposalCatalog from "./components/ProposalCatalog.svelte";
  import Entities from "./components/Entities.svelte";
  import Users from "./components/Users.svelte";
  import Login from "./components/Login.svelte";
  import Profile from "./components/Profile.svelte";
  import AdminAccount from "./components/AdminAccount.svelte";
  import SubmissionStatus from "./components/SubmissionStatus.svelte";
  import NavIcon from "./components/NavIcon.svelte";
  import { compress } from "./lib/image";
  import type { Application, DashboardData, Entity, Proposal, ProposalInput, User } from "./lib/types";
  let me: User | null = null,
    email = "",
    password = "",
    error = "",
    message = "",
    loading = true,
    busy = false;
  let noticeTimer: ReturnType<typeof setTimeout> | undefined;
  function dismissNotice() {
    if (noticeTimer) clearTimeout(noticeTimer);
    error = "";
    message = "";
  }
  const navigation = {
    dashboard: "Dashboard",
    proposals: "Proposal",
    applications: "Pengajuan",
    entities: "Instansi",
    users: "Pengguna",
    profile: "Profil",
    status: "Status Pengajuan",
    account: "Akun Admin",
  } as const;
  type Tab = keyof typeof navigation;
  const adminTabs: Tab[] = ["dashboard", "proposals", "applications", "entities", "users"];
  const userTabs: Tab[] = ["proposals", "status", "profile"];
  let tab: Tab = "dashboard";
  let entities: Entity[] = [],
    proposals: Proposal[] = [],
    applications: Application[] = [],
    selected: Application | null = null,
    dashboard: DashboardData | null = null,
    users: User[] = [];
  let dashboardProposalId = "";
  let entityName = "",
    entityType = "perusahaan",
    entityAddress = "",
    entityPhone = "",
    targetYear = new Date().getFullYear();
  let proposalEntity = "",
    proposalId = "",
    proposalOwner = "",
    selectedProposalId = "",
    proposalDate = "",
    openCreate = false,
    followDate = "",
    followNote = "",
    amount = "",
    realizationDate = "";
  let newName = "",
    newEmail = "",
    newPhone = "",
    online = navigator.onLine;
  function close() {
    selected = null;
  }
  function selectTab(next: Tab) {
    tab = next;
    selected = null;
    if (next === "status") selectedProposalId = "";
  }
  window.addEventListener("online", () => (online = true));
  window.addEventListener("offline", () => (online = false));
  async function api(path: string, options: RequestInit = {}) {
    const response = await fetch("/api" + path, {
      ...options,
      headers: {
        ...(options.body instanceof FormData
          ? {}
          : { "Content-Type": "application/json" }),
        ...options.headers,
      },
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "Permintaan gagal");
    return result;
  }
  const body = (data: unknown) => JSON.stringify(data);
  async function act(work: () => Promise<void>) {
    dismissNotice();
    busy = true;
    try {
      await work();
    } catch (e) {
      error = e instanceof Error ? e.message : String(e);
    } finally {
      busy = false;
      if (error || message) noticeTimer = setTimeout(dismissNotice, 6000);
    }
  }
  async function refresh() {
    [entities, proposals, applications] = await Promise.all([
      api("/entities"),
      api("/proposals"),
      api("/applications"),
    ]);
    if (dashboardProposalId && !proposals.some((proposal) => proposal.id === dashboardProposalId)) dashboardProposalId = "";
    if (me?.role === "admin")
      [dashboard, users] = await Promise.all([
        api("/dashboard" + (dashboardProposalId ? `?proposal_id=${encodeURIComponent(dashboardProposalId)}` : "")),
        api("/users"),
      ]);
    if (selected) selected = await api("/applications/" + selected.id);
  }
  async function filterDashboard(proposalId: string) {
    await act(async () => {
      const next = await api("/dashboard" + (proposalId ? `?proposal_id=${encodeURIComponent(proposalId)}` : ""));
      dashboard = next;
      dashboardProposalId = proposalId;
    });
  }
  async function boot() {
    try {
      me = await api("/me");
      tab = me?.role === "admin" ? "dashboard" : "proposals";
      await refresh();
    } catch {
      me = null;
    } finally {
      loading = false;
    }
  }
  boot();
  async function login() {
    await act(async () => {
      me = await api("/login", {
        method: "POST",
        body: body({ email, password }),
      });
      password = "";
      tab = me?.role === "admin" ? "dashboard" : "proposals";
      await refresh();
    });
  }
  async function logout() {
    await act(async () => {
      await api("/logout", { method: "POST" });
      me = null;
      selected = null;
      entities = [];
      proposals = [];
      applications = [];
      dashboard = null;
      users = [];
    });
  }
  async function open(id: string) {
    await act(async () => {
      selected = await api("/applications/" + id);
      tab = me?.role === "user" ? "status" : "applications";
    });
  }
  async function createEntity() {
    let created = false;
    await act(async () => {
      await api("/entities", {
        method: "POST",
        body: body({
          name: entityName,
          type: entityType,
          address: entityAddress,
          pic_phone: entityPhone,
          target_year: targetYear,
        }),
      });
      entityName = "";
      entityAddress = "";
      entityPhone = "";
      message = "Instansi tersimpan";
      await refresh();
      created = true;
    });
    return created;
  }
  async function updateEntity(id: string, data: { name: string; type: string; address: string; pic_phone: string; target_year: number | null }) {
    let saved = false;
    await act(async () => {
      await api(`/entities/${id}`, { method: "PATCH", body: body(data) });
      await refresh();
      message = "Instansi diperbarui";
      saved = true;
    });
    return saved;
  }
  async function deleteEntity(id: string) {
    let deleted = false;
    await act(async () => {
      await api(`/entities/${id}`, { method: "DELETE" });
      await refresh();
      message = "Instansi dihapus";
      deleted = true;
    });
    return deleted;
  }
  async function createApplication() {
    await act(async () => {
      const result = await api("/applications", {
        method: "POST",
        body: body({
          entity_id: proposalEntity,
          proposal_id: proposalId,
          owner_user_id: proposalOwner,
          proposal_received_at: proposalDate,
        }),
      });
      await refresh();
      selected = await api("/applications/" + result.id);
      proposalEntity = "";
      proposalId = "";
      proposalOwner = "";
      proposalDate = "";
      message = "Draf dibuat";
    });
  }
  async function upload(event: Event, kind?: string) {
    const input = event.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    if (!file || !selected) return;
    await act(async () => {
      const blob = await compress(file);
      const form = new FormData();
      form.append("file", blob, "bukti.jpg");
      const purpose =
        kind ||
        (selected?.status === "revision_requested" ? "revisi" : "proposal");
      await api("/applications/" + selected!.id + "/attachments", {
        method: "POST",
        headers: { "x-attachment-purpose": purpose },
        body: form,
      });
      selected = await api("/applications/" + selected!.id);
      message = "Berkas tersimpan";
    });
    input.value = "";
  }
  async function deleteAttachment(id: string) {
    if (!selected) return;
    await act(async () => {
      await api(`/applications/${selected!.id}/attachments/${id}`, { method: "DELETE" });
      selected = await api("/applications/" + selected!.id);
      message = "Bukti foto dihapus";
    });
  }
  async function deleteApplication(id: string) {
    let deleted = false;
    await act(async () => {
      await api(`/applications/${id}`, { method: "DELETE" });
      selected = null;
      await refresh();
      message = "Pengajuan dihapus";
      deleted = true;
    });
    return deleted;
  }
  async function action(path: string, data?: unknown, method = "POST") {
    if (!selected) return;
    await act(async () => {
      await api("/applications/" + selected!.id + path, {
        method,
        body: data ? body(data) : undefined,
      });
      await refresh();
      selected = await api("/applications/" + selected!.id);
      message = "Berhasil disimpan";
    });
  }
  async function createUser() {
    let created = false;
    await act(async () => {
      await api("/users", {
        method: "POST",
        body: body({ name: newName, email: newEmail, pic_phone: newPhone }),
      });
      newName = "";
      newEmail = "";
      newPhone = "";
      await refresh();
      message = "Akun dibuat";
      created = true;
    });
    return created;
  }
  async function updateUser(id: string, data: { name: string; email: string; pic_phone: string; active: boolean }) {
    let saved = false;
    await act(async () => {
      await api("/users/" + id, { method: "PATCH", body: body(data) });
      await refresh();
      message = "Pengguna diperbarui";
      saved = true;
    });
    return saved;
  }
  async function deleteUser(id: string) {
    let deleted = false;
    await act(async () => {
      await api("/users/" + id, { method: "DELETE" });
      await refresh();
      message = "Akses pengguna dihapus; riwayat tetap tersimpan";
      deleted = true;
    });
    return deleted;
  }
  async function saveProposalImages(id: string, images: { thumbnail: File | null; background: File | null }) {
    for (const kind of ["thumbnail", "background"] as const) {
      const file = images[kind];
      if (!file) continue;
      const form = new FormData();
      form.append("file", await compress(file), "proposal.jpg");
      await api(`/proposals/${id}/images/${kind}`, { method: "POST", body: form });
    }
  }
  async function createProposal(data: ProposalInput, images: { thumbnail: File | null; background: File | null }) {
    let created = false;
    await act(async () => {
      const createdProposal = await api("/proposals", { method: "POST", body: body(data) });
      await saveProposalImages(createdProposal.id, images);
      await refresh();
      message = "Proposal dibuat";
      created = true;
    });
    return created;
  }
  async function updateProposal(id: string, data: ProposalInput, images: { thumbnail: File | null; background: File | null }) {
    let saved = false;
    await act(async () => {
      await api("/proposals/" + id, { method: "PATCH", body: body(data) });
      await saveProposalImages(id, images);
      await refresh();
      message = "Proposal diperbarui";
      saved = true;
    });
    return saved;
  }
  async function deleteProposal(id: string) {
    let deleted = false;
    await act(async () => {
      await api(`/proposals/${id}`, { method: "DELETE" });
      await refresh();
      message = "Proposal dihapus";
      deleted = true;
    });
    return deleted;
  }
  function chooseProposal(id: string) {
    if (me?.role === "user") {
      selectedProposalId = id;
      selected = null;
      tab = "status";
      return;
    }
    proposalId = id;
    selected = null;
    openCreate = true;
    tab = "applications";
  }
  async function saveProfile(data: { name: string; email: string; pic_phone: string; position: string; organization_name: string }) {
    await act(async () => {
      await api("/me", { method: "PATCH", body: body(data) });
      me = await api("/me");
      await refresh();
      message = "Profil tersimpan";
    });
  }
  async function changeAdminPassword(current: string, newPassword: string) {
    await act(async () => {
      await api("/change-password", { method: "POST", body: body({ current, password: newPassword }) });
      me = null;
      selected = null;
      entities = [];
      proposals = [];
      applications = [];
      dashboard = null;
      users = [];
      message = "Kata sandi berhasil diganti. Masuk kembali dengan kata sandi baru.";
    });
  }
  async function saveAdminProfile(data: { name: string; position: string; pic_phone: string }) {
    await act(async () => {
      await api("/admin-profile", { method: "PATCH", body: body(data) });
      me = await api("/me");
      message = "Data petugas tersimpan";
    });
  }
  async function changeAdminEmail(nextEmail: string, current: string) {
    await act(async () => {
      await api("/change-email", { method: "POST", body: body({ email: nextEmail, current }) });
      me = null;
      selected = null;
      message = "Email login diganti. Masuk kembali dengan email baru.";
    });
  }
</script>

<svelte:head
  ><title>SmartPro</title><meta
    name="description"
    content="Kelola proposal, revisi, dan realisasi anggaran"
  /></svelte:head
>
{#if error || message}
  <div class="toast {error ? 'toast-error' : 'toast-success'}" role={error ? "alert" : "status"}>
    <span>{error || message}</span>
    <button type="button" aria-label="Tutup notifikasi" onclick={dismissNotice}>×</button>
  </div>
{/if}
{#if loading}<main class="splash" aria-busy="true">
    <div class="splash-content" role="status" aria-label="Memuat aplikasi SmartPro">
      <img src="/logo.svg" alt="SmartPro" class="splash-logo" />
      <div class="splash-spinner" aria-hidden="true"></div>
      <p>Memuat aplikasi…</p>
    </div>
  </main>
{:else if !me}
  <Login bind:email bind:password {busy} {login} />
{:else}
  <div class="app-shell w-full min-w-0 min-h-screen overflow-x-clip md:pb-0 md:flex">
    <aside
      class="hidden md:flex md:w-60 md:h-dvh md:sticky md:top-0 md:shrink-0 md:overflow-y-auto md:flex-col bg-brand-950 text-white p-5 gap-2 border-r border-brand-800"
    >
      <div class="flex items-center gap-3 mb-5">
        <img src="/icon.svg" alt="" class="w-9 h-9" />
        <h1 class="font-bold text-xl">SmartPro</h1>
      </div>
      {#each me.role === "admin" ? adminTabs : userTabs as item}<button
          class="text-left tap rounded-lg px-3 flex items-center gap-3 {tab === item
            ? 'bg-accent text-brand-950 font-semibold shadow-sm'
            : 'text-brand-200 hover:bg-brand-800'}"
          aria-current={tab === item ? "page" : undefined}
          onclick={() => selectTab(item)}
          ><NavIcon name={item} />{navigation[item]}</button
        >{/each}
      <div class="mt-auto text-sm border-t border-brand-700 pt-4">{#if me.role === "admin"}<button type="button" class="text-left w-full rounded-lg p-2 {tab === 'account' ? 'bg-accent text-brand-950' : 'hover:bg-brand-800'}" onclick={() => selectTab("account")} aria-label="Buka akun admin" aria-current={tab === "account" ? "page" : undefined}><span class="inline-block rounded-full px-2 py-0.5 text-xs font-bold mb-2 {tab === 'account' ? 'bg-brand-950 text-white' : 'bg-brand-700'}">Admin Utama</span><p class="font-semibold break-words">{me.name}</p><p class="break-all {tab === 'account' ? 'text-brand-950' : 'text-brand-200'}">{me.email}</p></button>{:else}<span class="inline-block rounded-full bg-brand-700 px-2 py-0.5 text-xs font-bold mb-2">Akun Pengguna</span><p class="font-semibold break-words">{me.name}</p><p class="text-brand-200 break-all">{me.email}</p>{/if}</div>
      <button class="text-left tap" onclick={logout}>Keluar</button>
    </aside>
    <div class="flex-1 min-w-0 max-w-full">
      <header
        class="bg-white border-b border-brand-100 p-4 md:px-8 flex items-center justify-between"
      >
        <div class="min-w-0">
          <h1 class="truncate font-bold text-xl">
            {navigation[tab]}
          </h1>
        </div>
        <div class="flex shrink-0 items-center gap-2 sm:gap-3">
          {#if me.role === "user"}<button type="button" class="flex items-center gap-2 rounded-xl border border-brand-200 bg-brand-50 px-2 sm:px-3 py-1.5 text-left hover:bg-brand-100" onclick={() => selectTab("profile")} aria-label="Buka profil pengguna">
            <span class="grid place-items-center size-9 rounded-full bg-brand-200 text-brand-950 font-bold">{me.name.slice(0, 1).toUpperCase()}</span>
            <span><span class="block max-w-24 sm:max-w-40 truncate text-sm font-semibold leading-tight">{me.name}</span><span class="block text-[10px] sm:text-[11px] font-bold text-brand-700 uppercase tracking-wide">Akun Pengguna</span></span>
          </button>{:else}<button type="button" class="max-w-28 rounded-lg px-2 py-1 text-right hover:bg-brand-50 sm:max-w-40" onclick={() => selectTab("account")} aria-label="Buka akun admin"><p class="truncate text-sm font-semibold">{me.name}</p><span class="inline-block rounded-full bg-brand-100 px-2 py-0.5 text-[11px] font-bold text-brand-800">Admin Utama</span></button>{/if}
          <button type="button" class="tap rounded-lg border border-brand-200 bg-white px-3 text-sm font-semibold text-brand-700 hover:bg-brand-50 md:hidden" onclick={logout}>Keluar</button>
        </div>
      </header>
      <main class="min-w-0 w-full max-w-6xl mx-auto space-y-5 {selected ? 'px-0 py-4 md:p-8' : 'p-4 md:p-8'}">
        {#if !online}<p class="card error" role="status">
            Offline. Data dan pengajuan memerlukan koneksi.
          </p>{/if}
        {#if tab === "dashboard" && me.role === "admin" && dashboard}<Dashboard
            {dashboard} {proposals} proposalId={dashboardProposalId} onProposalChange={filterDashboard}
          />{/if}
        {#if tab === "proposals"}<ProposalCatalog
            {proposals} {busy} {error} isAdmin={me.role === "admin"}
            {createProposal} {updateProposal} {deleteProposal} {chooseProposal}
          />{/if}
        {#if tab === "profile" && me.role === "user"}<Profile user={me} {busy} save={saveProfile} />{/if}
        {#if tab === "account" && me.role === "admin"}<AdminAccount user={me} {busy} changePassword={changeAdminPassword} saveProfile={saveAdminProfile} changeEmail={changeAdminEmail} />{/if}
        {#if tab === "status" && me.role === "user" && !selected}<SubmissionStatus {applications} {proposals} {open} selectedProposalId={selectedProposalId} clearSelection={() => selectedProposalId = ""} />{/if}
        {#if tab === "entities" && me.role === "admin"}<Entities
            {entities} {busy} {error} {createEntity} {updateEntity} {deleteEntity}
            bind:entityName bind:entityType bind:entityAddress bind:entityPhone bind:targetYear
          />{/if}
        {#if tab === "users" && me.role === "admin"}<Users
            {users} {busy} {error} {createUser} {updateUser} {deleteUser}
            bind:newName bind:newEmail bind:newPhone
          />{/if}
        {#if tab === "applications" || (tab === "status" && me.role === "user" && selected)}<Applications
            {selected} {applications} {entities} {proposals} {users} isAdmin={me.role === "admin"} {busy} {error} {openCreate}
            opened={() => openCreate = false}
            {close} {open} {createApplication} {upload} {deleteAttachment} {deleteApplication} {action}
            fetchApplication={(id) => api(`/applications/${id}`) as Promise<Application>}
            bind:proposalEntity bind:proposalId bind:proposalOwner bind:proposalDate
            bind:followDate bind:followNote bind:amount bind:realizationDate
          />{/if}
      </main>
    </div>
    <nav
      class="mobile-nav fixed md:hidden bottom-0 inset-x-0 bg-white border-t border-brand-100 grid {me.role === 'admin' ? 'grid-cols-5' : 'grid-cols-3'} z-20"
    >
      {#each me.role === "admin" ? adminTabs : userTabs as item}<button
          class="tap relative min-w-0 text-xs py-2 flex flex-col items-center justify-center gap-1 {tab === item
            ? 'bg-brand-50 text-brand-950 font-bold'
            : 'text-slate-600 hover:bg-brand-50'}"
          aria-current={tab === item ? "page" : undefined}
          onclick={() => selectTab(item)}
          >{#if tab === item}<span class="absolute inset-x-3 top-0 h-1 rounded-b-full bg-accent" aria-hidden="true"></span>{/if}<NavIcon name={item} /><span class="max-w-full truncate px-0.5">{navigation[item]}</span></button
        >{/each}
    </nav>
  </div>
{/if}
