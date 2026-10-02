<script lang="ts">
  import Dashboard from "./Dashboard.svelte";
  import { money } from "./format";
  import { compress } from "./image";
  import type { DashboardData } from "./types";
  type User = {
    id: string;
    name: string;
    email: string;
    role: "admin" | "user";
  };
  type Entity = { id: string; name: string };
  type Application = {
    id: string;
    entity_name: string;
    status: string;
    revision_no: number;
    proposal_received_at: string | null;
    owner_user_id: string;
    events?: Array<{
      id: string;
      kind: string;
      note: string;
      created_at: string;
    }>;
    attachments?: Array<{ id: string; purpose: string; revision_no: number }>;
    followUps?: Array<{
      id: string;
      stage: number;
      note: string;
      occurred_at: string;
    }>;
    realizations?: Array<{
      id: string;
      amount_idr: number;
      occurred_at: string;
    }>;
  };
  let me: User | null = null,
    email = "",
    password = "",
    error = "",
    message = "",
    loading = true,
    busy = false;
  let tab: "dashboard" | "applications" | "entities" | "users" = "applications";
  let entities: Entity[] = [],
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
    proposalDate = "",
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
    error = "";
    message = "";
    busy = true;
    try {
      await work();
    } catch (e) {
      error = e instanceof Error ? e.message : String(e);
    } finally {
      busy = false;
    }
  }
  async function refresh() {
    [entities, applications] = await Promise.all([
      api("/entities"),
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
    });
  }
  async function createApplication() {
    await act(async () => {
      const result = await api("/applications", {
        method: "POST",
        body: body({
          entity_id: proposalEntity,
          proposal_received_at: proposalDate,
        }),
      });
      await refresh();
      selected = await api("/applications/" + result.id);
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
    });
  }
</script>

<svelte:head
  ><title>Manajemen Anggaran</title><meta
    name="description"
    content="Kelola proposal, revisi, dan realisasi anggaran"
  /></svelte:head
>
{#if loading}<main class="min-h-screen grid place-items-center">
    Memuat aplikasi…
  </main>
{:else if !me}
  <main class="min-h-screen p-4 grid place-items-center">
    <form
      class="card w-full max-w-md space-y-5"
      onsubmit={(e) => {
        e.preventDefault();
        login();
      }}
    >
      <div>
        <img src="/logo.svg" alt="Anggaran" class="w-48 h-auto mb-5" />
        <h1 class="text-2xl font-bold mt-1">Masuk</h1>
        <p class="muted mt-1">
          Kelola proposal dan anggaran dalam satu tempat.
        </p>
      </div>
      <label class="field"
        >Email<input
          type="email"
          bind:value={email}
          required
          autocomplete="username"
        /></label
      ><label class="field"
        >Kata sandi<input
          type="password"
          bind:value={password}
          required
          autocomplete="current-password"
        /></label
      >{#if error}<p class="error" role="alert">{error}</p>{/if}<button
        class="btn tap w-full"
        disabled={busy}>Masuk</button
      >
    </form>
  </main>
{:else}
  <div class="min-h-screen pb-20 md:pb-0 md:flex">
    <aside
      class="hidden md:flex md:w-60 md:min-h-screen md:flex-col bg-teal-950 text-white p-5 gap-2"
    >
      <div class="flex items-center gap-3 mb-5">
        <img src="/icon.svg" alt="" class="w-9 h-9" />
        <h1 class="font-bold text-xl">Anggaran</h1>
      </div>
      {#each me.role === "admin" ? ["dashboard", "applications", "entities", "users"] : ["applications", "entities"] as item}<button
          class="text-left tap rounded-lg px-3 {tab === item
            ? 'bg-teal-700'
            : ''}"
          onclick={() => {
            tab = item as typeof tab;
            selected = null;
          }}
          >{(
            {
              dashboard: "Dashboard",
              applications: "Pengajuan",
              entities: "Entitas",
              users: "Pengguna",
            } as Record<string, string>
          )[item]}</button
        >{/each}
      <div class="mt-auto text-sm opacity-80">{me.name}<br />{me.email}</div>
      <button class="text-left tap" onclick={logout}>Keluar</button>
    </aside>
    <div class="flex-1 min-w-0">
      <header
        class="bg-white border-b border-teal-100 p-4 md:px-8 flex items-center justify-between"
      >
        <div>
          <p class="text-xs font-bold tracking-wide text-teal-700">ANGGARAN</p>
          <h1 class="font-bold text-xl">
            {tab === "dashboard"
              ? "Dashboard"
              : tab === "applications"
                ? "Pengajuan"
                : tab === "entities"
                  ? "Entitas"
                  : "Pengguna"}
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
          </p>{/if}{#if error}<p class="card error" role="alert">
            {error}
          </p>{/if}{#if message}<p class="card success" role="status">
            {message}
          </p>{/if}
        {#if tab === "dashboard" && me.role === "admin" && dashboard}<Dashboard
            {dashboard}
          />{/if}
        {#if tab === "entities"}<section class="card">
            <h2 class="font-bold mb-3">Tambah entitas target</h2>
            <form
              class="grid gap-3 md:grid-cols-2"
              onsubmit={(e) => {
                e.preventDefault();
                createEntity();
              }}
            >
              <label class="field"
                >Nama<input bind:value={entityName} required /></label
              ><label class="field"
                >Jenis<select bind:value={entityType}
                  ><option value="perusahaan">Perusahaan</option><option
                    value="instansi">Instansi</option
                  ><option value="individu">Individu</option></select
                ></label
              ><label class="field"
                >Alamat<input bind:value={entityAddress} /></label
              ><label class="field"
                >No. PIC<input type="tel" bind:value={entityPhone} /></label
              ><label class="field"
                >Tahun target<input
                  type="number"
                  min="2020"
                  max="2100"
                  bind:value={targetYear}
                /></label
              ><button class="btn self-end tap" disabled={busy}
                >Simpan entitas</button
              >
            </form>
          </section>
          <section class="card">
            <h2 class="font-bold mb-3">Daftar entitas</h2>
            <div class="space-y-2">
              {#each entities as entity}<p
                  class="border-b border-slate-100 py-2"
                >
                  {entity.name}
                </p>{/each}
            </div>
          </section>{/if}
        {#if tab === "users" && me.role === "admin"}<section class="card">
            <h2 class="font-bold mb-3">Buat admin user</h2>
            <form
              class="grid gap-3 md:grid-cols-2"
              onsubmit={(e) => {
                e.preventDefault();
                createUser();
              }}
            >
              <label class="field"
                >Nama<input bind:value={newName} required /></label
              ><label class="field"
                >Email<input
                  type="email"
                  bind:value={newEmail}
                  required
                /></label
              ><label class="field"
                >Kata sandi awal<input
                  type="password"
                  bind:value={newPassword}
                  minlength="8"
                  required
                /></label
              ><button class="btn self-end tap" disabled={busy}
                >Buat akun</button
              >
            </form>
          </section>
          <section class="card">
            <h2 class="font-bold">Pengguna</h2>
            {#each users as user}<p class="py-2 border-b border-slate-100">
                {user.name} · {user.email} · {user.role}
              </p>{/each}
          </section>{/if}
        {#if tab === "applications"}{#if selected}<button
              class="btn-secondary btn"
              onclick={() => (selected = null)}>Kembali</button
            >
            <section class="card space-y-4">
              <div>
                <h2 class="font-bold text-xl">{selected.entity_name}</h2>
                <p class="muted">
                  Status: {selected.status} · Revisi {selected.revision_no}
                </p>
              </div>
              <div>
                <h3 class="font-semibold mb-2">Berkas</h3>
                {#each selected.attachments || [] as attachment}<a
                    class="block text-teal-700 underline py-1"
                    href="/api/attachments/{attachment.id}"
                    target="_blank"
                    rel="noreferrer"
                    >{attachment.purpose} · revisi {attachment.revision_no}</a
                  >{/each}{#if ["draft", "revision_requested"].includes(selected.status)}<label
                    class="field mt-3"
                    >Unggah foto bukti, maksimal 5 MB setelah kompresi<input
                      type="file"
                      accept="image/*,.heic,.heif"
                      onchange={upload}
                      disabled={busy}
                    /></label
                  >{/if}
              </div>
              {#if selected.status === "draft"}<button
                  class="btn tap"
                  disabled={busy}
                  onclick={() => action("/submit")}>Kirim pengajuan</button
                >{/if}{#if selected.status === "revision_requested"}<button
                  class="btn tap"
                  disabled={busy}
                  onclick={() => action("/resubmit")}>Kirim revisi</button
                >{/if}
            </section>
            {#if me.role === "admin" && selected.status === "submitted"}<section
                class="card space-y-3"
              >
                <h3 class="font-bold">Keputusan</h3>
                <label class="field"
                  >Hasil<select bind:value={decision}
                    ><option value="approved">Setujui</option><option
                      value="revision_requested">Minta revisi</option
                    ><option value="rejected">Tolak</option></select
                  ></label
                ><label class="field"
                  >Alasan / catatan<textarea bind:value={reason} rows="3"
                  ></textarea></label
                ><button
                  class="btn tap"
                  disabled={busy}
                  onclick={() => action("/decision", { decision, reason })}
                  >Simpan keputusan</button
                >
              </section>{/if}
            {#if me.role === "admin"}<section class="grid md:grid-cols-2 gap-4">
                <form
                  class="card space-y-3"
                  onsubmit={(e) => {
                    e.preventDefault();
                    action("/follow-ups", {
                      stage: followStage,
                      occurred_at: followDate,
                      note: followNote,
                    });
                  }}
                >
                  <h3 class="font-bold">Follow up</h3>
                  <label class="field"
                    >Tahap<select bind:value={followStage}
                      ><option value={1}>1</option><option value={2}>2</option
                      ><option value={3}>3</option></select
                    ></label
                  ><label class="field"
                    >Tanggal<input
                      type="date"
                      bind:value={followDate}
                      required
                    /></label
                  ><label class="field"
                    >Catatan<textarea bind:value={followNote} required
                    ></textarea></label
                  ><button class="btn tap" disabled={busy}>Simpan</button>
                </form>
                <form
                  class="card space-y-3"
                  onsubmit={(e) => {
                    e.preventDefault();
                    action("/realizations", {
                      amount_idr: Number(amount),
                      occurred_at: realizationDate,
                    });
                  }}
                >
                  <h3 class="font-bold">Realisasi sumbangan</h3>
                  {#if selected.status === "approved"}<label class="field"
                      >Bukti realisasi<input
                        type="file"
                        accept="image/*,.heic,.heif"
                        onchange={(e) => upload(e, "realisasi")}
                        disabled={busy}
                      /></label
                    >{/if}<label class="field"
                    >Nominal Rp<input
                      type="number"
                      min="0"
                      step="1"
                      bind:value={amount}
                      required
                    /></label
                  ><label class="field"
                    >Tanggal<input
                      type="date"
                      bind:value={realizationDate}
                      required
                    /></label
                  ><button
                    class="btn tap"
                    disabled={busy || selected.status !== "approved"}
                    >Simpan</button
                  >
                </form>
              </section>{/if}
            <section class="card">
              <h3 class="font-bold mb-3">Timeline</h3>
              <ol class="border-l-2 border-teal-300 pl-4 space-y-3">
                {#each selected.events || [] as event}<li>
                    <p class="font-semibold">{event.kind}</p>
                    <p class="text-sm muted">
                      {event.note} · {new Date(
                        event.created_at + "Z",
                      ).toLocaleString("id-ID")}
                    </p>
                  </li>{/each}
              </ol>
              <h3 class="font-bold mt-5">Follow up</h3>
              {#each selected.followUps || [] as follow}<p class="text-sm py-1">
                  {follow.stage}. {follow.occurred_at} · {follow.note}
                </p>{/each}
              <h3 class="font-bold mt-5">Realisasi</h3>
              {#each selected.realizations || [] as realization}<p
                  class="text-sm py-1"
                >
                  {realization.occurred_at} · {money(realization.amount_idr)}
                </p>{/each}
            </section>
          {:else}<section class="card">
              <h2 class="font-bold mb-3">Pengajuan baru</h2>
              <form
                class="grid gap-3 md:grid-cols-3"
                onsubmit={(e) => {
                  e.preventDefault();
                  createApplication();
                }}
              >
                <label class="field"
                  >Entitas<select bind:value={proposalEntity} required
                    ><option value="">Pilih entitas</option
                    >{#each entities as entity}<option value={entity.id}
                        >{entity.name}</option
                      >{/each}</select
                  ></label
                ><label class="field"
                  >Tanggal proposal masuk<input
                    type="date"
                    bind:value={proposalDate}
                  /></label
                ><button class="btn tap self-end" disabled={busy}
                  >Buat draf</button
                >
              </form>
            </section>
            <section class="space-y-2">
              <h2 class="font-bold">Daftar pengajuan</h2>
              {#each applications as proposal}<button
                  class="card block w-full text-left tap"
                  onclick={() => open(proposal.id)}
                  ><span class="font-semibold">{proposal.entity_name}</span
                  ><span class="block text-sm muted"
                    >{proposal.status} · Revisi {proposal.revision_no} · {proposal.proposal_received_at ||
                      "Tanggal belum diisi"}</span
                  ></button
                >{:else}<p class="muted">Belum ada pengajuan.</p>{/each}
            </section>{/if}{/if}
      </main>
    </div>
    <nav
      class="fixed md:hidden bottom-0 inset-x-0 bg-white border-t border-teal-100 grid grid-cols-4 z-20"
    >
      {#each me.role === "admin" ? ["dashboard", "applications", "entities", "users"] : ["applications", "entities"] as item}<button
          class="tap text-xs py-2 {tab === item
            ? 'text-teal-700 font-bold'
            : 'text-slate-600'}"
          onclick={() => {
            tab = item as typeof tab;
            selected = null;
          }}
          >{(
            {
              dashboard: "Dashboard",
              applications: "Pengajuan",
              entities: "Entitas",
              users: "Pengguna",
            } as Record<string, string>
          )[item]}</button
        >{/each}
    </nav>
  </div>
{/if}
