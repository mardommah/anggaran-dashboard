<script lang="ts">
  import Dashboard from "./components/Dashboard.svelte";
  import Applications from "./components/Applications.svelte";
  import ProposalCatalog from "./components/ProposalCatalog.svelte";
  import Entities from "./components/Entities.svelte";
  import Users from "./components/Users.svelte";
  import Login from "./components/Login.svelte";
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
    entities: "Entitas",
    users: "Pengguna",
  } as const;
  type Tab = keyof typeof navigation;
  const adminTabs: Tab[] = ["dashboard", "proposals", "applications", "entities", "users"];
  const userTabs: Tab[] = ["proposals", "applications", "entities"];
  let tab: Tab = "applications";
  let entities: Entity[] = [],
    proposals: Proposal[] = [],
    applications: Application[] = [],
    selected: Application | null = null,
    dashboard: DashboardData | null = null,
    users: User[] = [];
  let entityName = "",
    entityType = "perusahaan",
    entityAddress = "",
    entityPhone = "",
    targetYear = new Date().getFullYear();
  let proposalEntity = "",
    proposalId = "",
    proposalDate = "",
    openCreate = false,
    decision = "approved",
    reason = "",
    followStage = 1,
    followDate = "",
    followNote = "",
    amount = "",
    realizationDate = "";
  let newName = "",
    newEmail = "",
    newPassword = "",
    online = navigator.onLine;
  function close() {
    selected = null;
  }
  function selectTab(next: Tab) {
    tab = next;
    selected = null;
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
    if (me?.role === "admin")
      [dashboard, users] = await Promise.all([
        api("/dashboard"),
        api("/users"),
      ]);
    if (selected) selected = await api("/applications/" + selected.id);
  }
  async function boot() {
    try {
      me = await api("/me");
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
      tab = "applications";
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
      message = "Entitas tersimpan";
      await refresh();
      created = true;
    });
    return created;
  }
  async function createApplication() {
    await act(async () => {
      const result = await api("/applications", {
        method: "POST",
        body: body({
          entity_id: proposalEntity,
          proposal_id: proposalId,
          proposal_received_at: proposalDate,
        }),
      });
      await refresh();
      selected = await api("/applications/" + result.id);
      proposalEntity = "";
      proposalId = "";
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
  async function action(path: string, data?: unknown) {
    if (!selected) return;
    await act(async () => {
      await api("/applications/" + selected!.id + path, {
        method: "POST",
        body: data ? body(data) : undefined,
      });
      await refresh();
      message = "Berhasil disimpan";
    });
  }
  async function createUser() {
    let created = false;
    await act(async () => {
      await api("/users", {
        method: "POST",
        body: body({ name: newName, email: newEmail, password: newPassword }),
      });
      newName = "";
      newEmail = "";
      newPassword = "";
      await refresh();
      message = "Akun dibuat";
      created = true;
    });
    return created;
  }
  async function updateUser(id: string, data: { name: string; email: string; password?: string; active: boolean }) {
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
  async function createProposal(data: ProposalInput) {
    let created = false;
    await act(async () => {
      await api("/proposals", { method: "POST", body: body(data) });
      await refresh();
      message = "Proposal dibuat";
      created = true;
    });
    return created;
  }
  async function updateProposal(id: string, data: ProposalInput) {
    let saved = false;
    await act(async () => {
      await api("/proposals/" + id, { method: "PATCH", body: body(data) });
      await refresh();
      message = "Proposal diperbarui";
      saved = true;
    });
    return saved;
  }
  function chooseProposal(id: string) {
    proposalId = id;
    selected = null;
    openCreate = true;
    tab = "applications";
  }
</script>

<svelte:head
  ><title>My-Anggaran</title><meta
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
{#if loading}<main class="min-h-screen grid place-items-center">
    Memuat aplikasi…
  </main>
{:else if !me}
  <Login bind:email bind:password {busy} {login} />
{:else}
  <div class="min-h-screen pb-20 md:pb-0 md:flex">
    <aside
      class="hidden md:flex md:w-60 md:min-h-screen md:flex-col bg-teal-950 text-white p-5 gap-2"
    >
      <div class="flex items-center gap-3 mb-5">
        <img src="/icon.svg" alt="" class="w-9 h-9" />
        <h1 class="font-bold text-xl">My-Anggaran</h1>
      </div>
      {#each me.role === "admin" ? adminTabs : userTabs as item}<button
          class="text-left tap rounded-lg px-3 flex items-center gap-3 {tab === item
            ? 'bg-teal-700'
            : ''}"
          onclick={() => selectTab(item)}
          ><NavIcon name={item} />{navigation[item]}</button
        >{/each}
      <div class="mt-auto text-sm opacity-80">{me.name}<br />{me.email}</div>
      <button class="text-left tap" onclick={logout}>Keluar</button>
    </aside>
    <div class="flex-1 min-w-0">
      <header
        class="bg-white border-b border-teal-100 p-4 md:px-8 flex items-center justify-between"
      >
        <div>
          <p class="text-xs font-bold tracking-wide text-teal-700">MY-ANGGARAN</p>
          <h1 class="font-bold text-xl">
            {navigation[tab]}
          </h1>
        </div>
        <div class="text-right">
          <p class="text-sm font-medium">{me.name}</p>
          <button class="text-xs text-teal-700 md:hidden" onclick={logout}
            >Keluar</button
          >
        </div>
      </header>
      <main class="p-4 md:p-8 max-w-6xl mx-auto space-y-5">
        {#if !online}<p class="card error" role="status">
            Offline. Data dan pengajuan memerlukan koneksi.
          </p>{/if}
        {#if tab === "dashboard" && me.role === "admin" && dashboard}<Dashboard
            {dashboard}
          />{/if}
        {#if tab === "proposals"}<ProposalCatalog
            {proposals} {busy} {error} isAdmin={me.role === "admin"}
            {createProposal} {updateProposal} {chooseProposal}
          />{/if}
        {#if tab === "entities"}<Entities
            {entities} {busy} {error} {createEntity}
            bind:entityName bind:entityType bind:entityAddress bind:entityPhone bind:targetYear
          />{/if}
        {#if tab === "users" && me.role === "admin"}<Users
            {users} {busy} {error} {createUser} {updateUser} {deleteUser}
            bind:newName bind:newEmail bind:newPassword
          />{/if}
        {#if tab === "applications"}<Applications
            {selected} {applications} {entities} {proposals} isAdmin={me.role === "admin"} {busy} {error} {openCreate}
            opened={() => openCreate = false}
            {close} {open} {createApplication} {upload} {action}
            bind:proposalEntity bind:proposalId bind:proposalDate bind:decision bind:reason
            bind:followStage bind:followDate bind:followNote bind:amount bind:realizationDate
          />{/if}
      </main>
    </div>
    <nav
      class="fixed md:hidden bottom-0 inset-x-0 bg-white border-t border-teal-100 grid {me.role === 'admin' ? 'grid-cols-5' : 'grid-cols-3'} z-20"
    >
      {#each me.role === "admin" ? adminTabs : userTabs as item}<button
          class="tap min-w-0 text-xs py-2 flex flex-col items-center justify-center gap-1 {tab === item
            ? 'text-teal-700 font-bold'
            : 'text-slate-600'}"
          onclick={() => selectTab(item)}
          ><NavIcon name={item} /><span>{navigation[item]}</span></button
        >{/each}
    </nav>
  </div>
{/if}
