<script lang="ts">
  import type { Proposal, ProposalInput } from "../lib/types";

  export let proposals: Proposal[];
  export let isAdmin: boolean;
  export let busy: boolean;
  export let error: string;
  export let createProposal: (data: ProposalInput) => Promise<boolean>;
  export let updateProposal: (id: string, data: ProposalInput) => Promise<boolean>;
  export let chooseProposal: (id: string) => void;
  let createDialog: HTMLDialogElement;
  let editDialog: HTMLDialogElement;
  let target: Proposal | null = null;
  let name = "";
  let description = "";
  let status: Proposal["status"] = "active";
  let startsOn = "";
  let endsOn = "";
  let search = "";
  let statusFilter = "";
  let page = 1;
  const pageSize = 10;
  $: filtered = proposals.filter((proposal) =>
    (!search.trim() || proposal.name.toLocaleLowerCase("id").includes(search.trim().toLocaleLowerCase("id"))) &&
    (!statusFilter || proposal.effective_status === statusFilter)
  );
  $: pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  $: if (page > pageCount) page = pageCount;
  $: visible = filtered.slice((page - 1) * pageSize, page * pageSize);
  function startCreate() {
    name = "";
    description = "";
    status = "active";
    startsOn = "";
    endsOn = "";
    createDialog.showModal();
  }
  function startEdit(proposal: Proposal) {
    target = proposal;
    name = proposal.name;
    description = proposal.description;
    status = proposal.status;
    startsOn = proposal.starts_on || "";
    endsOn = proposal.ends_on || "";
    editDialog.showModal();
  }
</script>

<section class="card space-y-4">
  <div class="flex flex-wrap items-center justify-between gap-3">
    <div><h2 class="font-bold">Daftar proposal</h2><p class="muted text-sm">Pilih proposal aktif untuk membuat pengajuan.</p></div>
    {#if isAdmin}<button class="btn tap" onclick={startCreate}>Tambah proposal</button>{/if}
  </div>
  <div class="grid gap-3 sm:grid-cols-2">
    <label class="field">Cari nama proposal<input type="search" placeholder="Cari proposal" bind:value={search} oninput={() => page = 1} /></label>
    <label class="field">Status<select bind:value={statusFilter} onchange={() => page = 1}>
      <option value="">Semua status</option>
      <option value="active">Aktif</option>
      <option value="scheduled">Terjadwal</option>
      <option value="closed">Tutup</option>
    </select></label>
  </div>
  <p class="text-sm muted" role="status">{filtered.length} proposal ditemukan</p>
  <div class="table-scroll">
    <table class="data-table">
      <thead><tr><th scope="col">Nama proposal</th><th scope="col">Deskripsi</th><th scope="col">Periode aktif</th><th scope="col">Status</th><th scope="col">Aksi</th></tr></thead>
      <tbody>
        {#each visible as proposal}
          <tr>
            <td class="font-semibold">{proposal.name}</td>
            <td>{proposal.description || "—"}</td>
            <td>{proposal.starts_on && proposal.ends_on ? `${proposal.starts_on} s.d. ${proposal.ends_on}` : "—"}</td>
            <td>{proposal.effective_status === "active" ? "Aktif" : proposal.effective_status === "scheduled" ? "Terjadwal" : "Tutup"}</td>
            <td><div class="flex gap-3 whitespace-nowrap">
              {#if proposal.effective_status === "active"}<button class="table-action tap" onclick={() => chooseProposal(proposal.id)}>Pilih</button>{/if}
              {#if isAdmin}<button class="table-action tap" onclick={() => startEdit(proposal)}>Edit</button>{/if}
              {#if proposal.effective_status !== "active" && !isAdmin}—{/if}
            </div></td>
          </tr>
        {:else}
          <tr><td colspan="5" class="muted">Tidak ada proposal sesuai filter.</td></tr>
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

{#if isAdmin}
  <dialog bind:this={createDialog} class="form-dialog" aria-labelledby="create-proposal-title">
    <h2 id="create-proposal-title" class="font-bold text-xl mb-5">Tambah proposal</h2>
    {#if error}<div class="toast toast-error dialog-toast" role="alert">{error}</div>{/if}
    <form class="space-y-4" onsubmit={async (event) => {
      event.preventDefault();
      if (await createProposal({ name, description, status, starts_on: status === "scheduled" ? startsOn : null, ends_on: status === "scheduled" ? endsOn : null })) createDialog.close();
    }}>
      <label class="field">Nama proposal<input bind:value={name} maxlength="180" required /></label>
      <label class="field">Deskripsi<textarea bind:value={description} maxlength="2000" rows="4"></textarea></label>
      <label class="field">Status<select bind:value={status}><option value="active">Aktif</option><option value="scheduled">Terjadwal</option><option value="closed">Tutup</option></select></label>
      {#if status === "scheduled"}
        <label class="field">Tanggal mulai<input type="date" bind:value={startsOn} required /></label>
        <label class="field">Tanggal akhir<input type="date" bind:value={endsOn} min={startsOn} required /></label>
      {/if}
      <div class="flex justify-end gap-2 pt-3 border-t border-teal-100">
        <button type="button" class="btn btn-secondary tap" onclick={() => createDialog.close()}>Batal</button>
        <button type="submit" class="btn tap" disabled={busy}>Simpan proposal</button>
      </div>
    </form>
  </dialog>
  <dialog bind:this={editDialog} class="form-dialog" aria-labelledby="edit-proposal-title">
    <h2 id="edit-proposal-title" class="font-bold text-xl mb-5">Edit proposal</h2>
    {#if error}<div class="toast toast-error dialog-toast" role="alert">{error}</div>{/if}
    <form class="space-y-4" onsubmit={async (event) => {
      event.preventDefault();
      if (target && await updateProposal(target.id, { name, description, status, starts_on: status === "scheduled" ? startsOn : null, ends_on: status === "scheduled" ? endsOn : null })) editDialog.close();
    }}>
      <label class="field">Nama proposal<input bind:value={name} maxlength="180" required /></label>
      <label class="field">Deskripsi<textarea bind:value={description} maxlength="2000" rows="4"></textarea></label>
      <label class="field">Status<select bind:value={status}><option value="active">Aktif</option><option value="scheduled">Terjadwal</option><option value="closed">Tutup</option></select></label>
      {#if status === "scheduled"}
        <label class="field">Tanggal mulai<input type="date" bind:value={startsOn} required /></label>
        <label class="field">Tanggal akhir<input type="date" bind:value={endsOn} min={startsOn} required /></label>
      {/if}
      <div class="flex justify-end gap-2 pt-3 border-t border-teal-100">
        <button type="button" class="btn btn-secondary tap" onclick={() => editDialog.close()}>Batal</button>
        <button type="submit" class="btn tap" disabled={busy}>Simpan perubahan</button>
      </div>
    </form>
  </dialog>
{/if}
