<script lang="ts">
  import { onMount } from "svelte";
  import { money } from "../lib/format";
  import type { Application, Entity, Proposal } from "../lib/types";

  export let selected: Application | null;
  export let applications: Application[];
  export let entities: Entity[];
  export let proposals: Proposal[];
  export let isAdmin: boolean;
  export let busy: boolean;
  export let error: string;
  export let proposalEntity: string;
  export let proposalId: string;
  export let proposalDate: string;
  export let openCreate: boolean;
  export let opened: () => void;
  export let decision: string;
  export let reason: string;
  export let followStage: number;
  export let followDate: string;
  export let followNote: string;
  export let amount: string;
  export let realizationDate: string;
  export let close: () => void;
  export let open: (id: string) => Promise<void>;
  export let createApplication: () => Promise<void>;
  export let upload: (event: Event, kind?: string) => Promise<void>;
  export let action: (path: string, data?: unknown) => Promise<void>;
  let createDialog: HTMLDialogElement;
  let searchName = "";
  let statusFilter = "";
  let minAmount = "";
  let maxAmount = "";
  let fromDate = "";
  let toDate = "";
  let page = 1;
  const pageSize = 10;
  const statusLabels: Record<string, string> = {
    draft: "Draf",
    submitted: "Diajukan",
    revision_requested: "Perlu revisi",
    approved: "Disetujui",
    rejected: "Ditolak",
  };
  $: filteredApplications = applications.filter((proposal) => {
    if (searchName && !proposal.entity_name.toLocaleLowerCase("id").includes(searchName.trim().toLocaleLowerCase("id"))) return false;
    if (statusFilter && proposal.status !== statusFilter) return false;
    const amount = proposal.realized_amount_idr;
    if (minAmount !== "" && (amount == null || amount < Number(minAmount))) return false;
    if (maxAmount !== "" && (amount == null || amount > Number(maxAmount))) return false;
    const date = proposal.proposal_received_at;
    if (fromDate && (!date || date < fromDate)) return false;
    if (toDate && (!date || date > toDate)) return false;
    return true;
  });
  $: pageCount = Math.max(1, Math.ceil(filteredApplications.length / pageSize));
  $: if (page > pageCount) page = pageCount;
  $: visibleApplications = filteredApplications.slice((page - 1) * pageSize, page * pageSize);
  function clearFilters() {
    searchName = statusFilter = minAmount = maxAmount = fromDate = toDate = "";
    page = 1;
  }
  onMount(() => {
    if (openCreate && !selected) {
      createDialog.showModal();
      opened();
    }
  });
</script>

{#if selected}<button
    class="btn-secondary btn"
    onclick={close}>Kembali</button
  >
  <section class="card space-y-4">
    <div>
      <h2 class="font-bold text-xl">{selected.entity_name}</h2>
      <p class="muted">
        {selected.proposal_name || "Proposal lama"} · Status: {selected.status} · Revisi {selected.revision_no}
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
  {#if isAdmin && selected.status === "submitted"}<section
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
  {#if isAdmin}<section class="grid md:grid-cols-2 gap-4">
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
{:else}
  <section class="space-y-4">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <h2 class="font-bold text-lg">Daftar pengajuan</h2>
      <button class="btn tap" onclick={() => createDialog.showModal()}>Pengajuan baru</button>
    </div>
    <div class="card space-y-3">
      <h3 class="font-semibold">Cari dan filter</h3>
      <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <label class="field">Nama entitas<input type="search" placeholder="Cari nama" bind:value={searchName} oninput={() => page = 1} /></label>
        <label class="field">Status<select bind:value={statusFilter} onchange={() => page = 1}>
          <option value="">Semua status</option>
          {#each Object.entries(statusLabels) as [value, label]}<option {value}>{label}</option>{/each}
        </select></label>
        <label class="field">Realisasi minimum (Rp)<input type="number" min="0" step="1" bind:value={minAmount} oninput={() => page = 1} /></label>
        <label class="field">Realisasi maksimum (Rp)<input type="number" min="0" step="1" bind:value={maxAmount} oninput={() => page = 1} /></label>
        <label class="field">Tanggal proposal dari<input type="date" bind:value={fromDate} onchange={() => page = 1} /></label>
        <label class="field">Tanggal proposal sampai<input type="date" bind:value={toDate} onchange={() => page = 1} /></label>
      </div>
      <button class="btn btn-secondary tap" onclick={clearFilters}>Reset filter</button>
    </div>
    <p class="text-sm muted" role="status">{filteredApplications.length} pengajuan ditemukan</p>
    <div class="table-scroll card">
      <table class="data-table">
        <thead><tr>
          <th scope="col">Nama entitas</th>
          <th scope="col">Proposal</th>
          <th scope="col">Status</th>
          <th scope="col">Revisi</th>
          <th scope="col">Tanggal proposal</th>
          <th scope="col">Realisasi</th>
          <th scope="col">Aksi</th>
        </tr></thead>
        <tbody>
          {#each visibleApplications as proposal}
            <tr>
              <td class="font-semibold">{proposal.entity_name}</td>
              <td>{proposal.proposal_name || "Proposal lama"}</td>
              <td>{statusLabels[proposal.status] || proposal.status}</td>
              <td>{proposal.revision_no}</td>
              <td>{proposal.proposal_received_at || "—"}</td>
              <td>{proposal.realized_amount_idr == null ? "Belum ada" : money(proposal.realized_amount_idr)}</td>
              <td><button class="table-action tap" onclick={() => open(proposal.id)} aria-label="Lihat pengajuan {proposal.entity_name}">Lihat</button></td>
            </tr>
          {:else}
            <tr><td colspan="7" class="muted">Tidak ada pengajuan sesuai filter.</td></tr>
          {/each}
        </tbody>
      </table>
    </div>
    {#if pageCount > 1}<div class="flex items-center justify-between gap-3">
      <button class="btn btn-secondary tap" disabled={page === 1} onclick={() => page--}>Sebelumnya</button>
      <span class="text-sm muted">Halaman {page} dari {pageCount}</span>
      <button class="btn btn-secondary tap" disabled={page === pageCount} onclick={() => page++}>Berikutnya</button>
    </div>{/if}
  </section>
  <dialog bind:this={createDialog} class="form-dialog" aria-labelledby="proposal-dialog-title">
    <div class="flex items-start justify-between gap-3 mb-5">
      <h2 id="proposal-dialog-title" class="font-bold text-xl">Pengajuan baru</h2>
      <button type="button" class="btn btn-secondary tap" aria-label="Tutup" onclick={() => createDialog.close()}>Tutup</button>
    </div>
    {#if error}<div class="toast toast-error dialog-toast" role="alert">{error}</div>{/if}
    <form class="space-y-4" onsubmit={(event) => { event.preventDefault(); createApplication(); }}>
      <label class="field">Proposal<select bind:value={proposalId} required>
        <option value="">Pilih proposal aktif</option>
        {#each proposals.filter((proposal) => proposal.effective_status === "active") as proposal}<option value={proposal.id}>{proposal.name}</option>{/each}
      </select></label>
      {#if !proposals.some((proposal) => proposal.effective_status === "active")}<p class="muted text-sm">Belum ada proposal aktif. Admin utama perlu membuka proposal terlebih dahulu.</p>{/if}
      <label class="field">Entitas<select bind:value={proposalEntity} required>
        <option value="">Pilih entitas</option>
        {#each entities as entity}<option value={entity.id}>{entity.name}</option>{/each}
      </select></label>
      <label class="field">Tanggal proposal masuk<input type="date" bind:value={proposalDate} /></label>
      <div class="flex justify-end gap-2 pt-3 border-t border-teal-100">
        <button type="button" class="btn btn-secondary tap" onclick={() => createDialog.close()}>Batal</button>
        <button type="submit" class="btn tap" disabled={busy || !proposals.some((proposal) => proposal.effective_status === "active")}>Buat draf</button>
      </div>
    </form>
  </dialog>
{/if}
