<script lang="ts">
  import { dateOnly } from "../lib/format";
  import type { Proposal, ProposalInput } from "../lib/types";
  import FilePicker from "./FilePicker.svelte";
  import DateInput from "./DateInput.svelte";

  export let proposals: Proposal[];
  export let isAdmin: boolean;
  export let busy: boolean;
  export let error: string;
  type Images = { thumbnail: File | null; background: File | null };
  export let createProposal: (data: ProposalInput, images: Images) => Promise<boolean>;
  export let updateProposal: (id: string, data: ProposalInput, images: Images) => Promise<boolean>;
  export let deleteProposal: (id: string) => Promise<boolean>;
  export let chooseProposal: (id: string) => void;
  let createDialog: HTMLDialogElement;
  let editDialog: HTMLDialogElement;
  let deleteDialog: HTMLDialogElement;
  let target: Proposal | null = null;
  let name = "";
  let description = "";
  let status: Proposal["status"] = "active";
  let startsOn = "";
  let endsOn = "";
  let thumbnail: File | null = null;
  let background: File | null = null;
  let search = "";
  let statusFilter = isAdmin ? "" : "active";
  let page = 1;
  let exporting = false;
  let exportError = "";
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
    thumbnail = null;
    background = null;
    createDialog.showModal();
  }
  function startEdit(proposal: Proposal) {
    target = proposal;
    name = proposal.name;
    description = proposal.description;
    status = proposal.status;
    startsOn = proposal.starts_on || "";
    endsOn = proposal.ends_on || "";
    thumbnail = null;
    background = null;
    editDialog.showModal();
  }
  function startDelete(proposal: Proposal) {
    target = proposal;
    deleteDialog.showModal();
  }
  function toggleActive(proposal: Proposal) {
    return updateProposal(proposal.id, {
      name: proposal.name,
      description: proposal.description,
      status: proposal.status === "active" ? "closed" : "active",
      starts_on: null,
      ends_on: null,
    }, { thumbnail: null, background: null });
  }
  async function exportXlsx() {
    exporting = true;
    exportError = "";
    try {
      const { default: writeXlsxFile } = await import("write-excel-file/browser");
      const statusName = { active: "Aktif", scheduled: "Terjadwal", closed: "Nonaktif" };
      const rows = [
        ["Proposal", "Deskripsi", "Mulai aktif", "Selesai aktif", "Status"],
        ...filtered.map((proposal) => [
          proposal.name,
          proposal.description,
          proposal.starts_on ? dateOnly(proposal.starts_on) : "",
          proposal.ends_on ? dateOnly(proposal.ends_on) : "",
          statusName[proposal.effective_status],
        ]),
      ];
      await writeXlsxFile(rows, { sheet: "Proposal", columns: [{ width: 32 }, { width: 60 }, { width: 18 }, { width: 18 }, { width: 16 }] }).toFile("proposal.xlsx");
    } catch {
      exportError = "Gagal mengekspor proposal. Coba lagi.";
    } finally {
      exporting = false;
    }
  }
</script>

<section class="card space-y-4">
  <div class="flex flex-wrap items-center justify-between gap-3">
    <div><h2 class="font-bold">Daftar proposal</h2><p class="muted text-sm">{isAdmin ? "Kelola proposal dan buat pengajuan." : "Lihat proposal aktif dan status pengajuan Anda."}</p></div>
    <div class="flex flex-wrap gap-2">
      <button type="button" class="btn btn-secondary tap" disabled={exporting || !filtered.length} onclick={exportXlsx}>{exporting ? "Mengekspor..." : "Export to XLSX"}</button>
      {#if isAdmin}<button class="btn tap" onclick={startCreate}>Tambah proposal</button>{/if}
    </div>
  </div>
  <div class="grid gap-3 sm:grid-cols-2">
    <label class="field">Cari nama proposal<input type="search" placeholder="Cari proposal" bind:value={search} oninput={() => page = 1} /></label>
    <label class="field">Status<select bind:value={statusFilter} onchange={() => page = 1}>
      <option value="">Semua status</option>
      <option value="active">Aktif</option>
      <option value="scheduled">Terjadwal</option>
      <option value="closed">Nonaktif</option>
    </select></label>
  </div>
  <p class="text-sm muted" role="status">{filtered.length} proposal ditemukan</p>
  {#if exportError}<p class="text-sm text-status-error" role="alert">{exportError}</p>{/if}
  {#if !isAdmin}
    <div class="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {#each visible as proposal}
        <article class="overflow-hidden rounded-xl border border-brand-100 bg-white">
          <div class="h-28 bg-cover bg-center" style={`background-image:url('${proposal.background_url || "/proposal-background.svg"}')`}></div>
          <div class="p-4 space-y-3">
            <div class="flex items-start gap-3"><img src={proposal.thumbnail_url || "/proposal-thumbnail.svg"} alt="" class="h-14 w-16 rounded-lg object-cover" /><div><h3 class="font-semibold">{proposal.name}</h3><p class="text-sm muted">{proposal.effective_status === "active" ? "Aktif" : proposal.effective_status === "scheduled" ? "Terjadwal" : "Nonaktif"}</p></div></div>
            <p class="text-sm">{proposal.description || "Belum ada deskripsi."}</p>
            {#if proposal.starts_on && proposal.ends_on}<p class="text-sm muted">{dateOnly(proposal.starts_on)} s.d. {dateOnly(proposal.ends_on)}</p>{/if}
            <button class="btn tap" onclick={() => chooseProposal(proposal.id)}>Lihat status</button>
          </div>
        </article>
      {:else}<p class="muted">Tidak ada proposal sesuai filter.</p>{/each}
    </div>
  {:else}
  <div class="table-scroll">
    <table class="data-table">
      <thead><tr><th scope="col">Proposal</th><th scope="col">Deskripsi</th><th scope="col">Periode aktif</th><th scope="col">Status</th><th scope="col">Aksi</th></tr></thead>
      <tbody>
        {#each visible as proposal}
          <tr>
            <td><div class="flex items-center gap-3"><img src={proposal.thumbnail_url || "/proposal-thumbnail.svg"} alt="" class="h-12 w-16 rounded-lg object-cover" /><span class="font-semibold">{proposal.name}</span></div></td>
            <td>{proposal.description || "—"}</td>
            <td>{proposal.starts_on && proposal.ends_on ? `${dateOnly(proposal.starts_on)} s.d. ${dateOnly(proposal.ends_on)}` : "—"}</td>
            <td>{proposal.effective_status === "active" ? "Aktif" : proposal.effective_status === "scheduled" ? "Terjadwal" : "Nonaktif"}</td>
            <td><div class="flex gap-3 whitespace-nowrap">
              {#if proposal.effective_status === "active"}<button class="table-action tap" onclick={() => chooseProposal(proposal.id)}>Pilih</button>{/if}
              {#if isAdmin}<button class="table-action tap" onclick={() => startEdit(proposal)}>Edit</button>{#if proposal.status !== "scheduled"}<button class="table-action tap" disabled={busy} onclick={() => toggleActive(proposal)}>{proposal.status === "active" ? "Nonaktifkan" : "Aktifkan"}</button>{/if}<button class="table-action table-action-danger tap" onclick={() => startDelete(proposal)}>Hapus</button>{/if}
              {#if proposal.effective_status !== "active" && !isAdmin}—{/if}
            </div></td>
          </tr>
        {:else}
          <tr><td colspan="5" class="muted">Tidak ada proposal sesuai filter.</td></tr>
        {/each}
      </tbody>
    </table>
  </div>
  {/if}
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
      if (await createProposal({ name, description, status, starts_on: status === "scheduled" ? startsOn : null, ends_on: status === "scheduled" ? endsOn : null }, { thumbnail, background })) createDialog.close();
    }}>
      <label class="field">Nama proposal<input bind:value={name} maxlength="180" required /></label>
      <label class="field">Deskripsi<textarea bind:value={description} maxlength="2000" rows="4"></textarea></label>
      <FilePicker label="Thumbnail (opsional)" onchange={(event) => thumbnail = (event.currentTarget as HTMLInputElement).files?.[0] || null} />
      <FilePicker label="Background (opsional)" onchange={(event) => background = (event.currentTarget as HTMLInputElement).files?.[0] || null} />
      <label class="field">Status<select bind:value={status}><option value="active">Aktif</option><option value="scheduled">Terjadwal</option><option value="closed">Nonaktif</option></select></label>
      {#if status === "scheduled"}
        <label class="field">Tanggal mulai<DateInput bind:value={startsOn} required /></label>
        <label class="field">Tanggal akhir<DateInput bind:value={endsOn} min={startsOn} required /></label>
      {/if}
      <div class="flex justify-end gap-2 pt-3 border-t border-brand-100">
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
      if (target && await updateProposal(target.id, { name, description, status, starts_on: status === "scheduled" ? startsOn : null, ends_on: status === "scheduled" ? endsOn : null }, { thumbnail, background })) editDialog.close();
    }}>
      <label class="field">Nama proposal<input bind:value={name} maxlength="180" required /></label>
      <label class="field">Deskripsi<textarea bind:value={description} maxlength="2000" rows="4"></textarea></label>
      <FilePicker label="Ganti thumbnail (opsional)" onchange={(event) => thumbnail = (event.currentTarget as HTMLInputElement).files?.[0] || null} />
      <FilePicker label="Ganti background (opsional)" onchange={(event) => background = (event.currentTarget as HTMLInputElement).files?.[0] || null} />
      <label class="field">Status<select bind:value={status}><option value="active">Aktif</option><option value="scheduled">Terjadwal</option><option value="closed">Nonaktif</option></select></label>
      {#if status === "scheduled"}
        <label class="field">Tanggal mulai<DateInput bind:value={startsOn} required /></label>
        <label class="field">Tanggal akhir<DateInput bind:value={endsOn} min={startsOn} required /></label>
      {/if}
      <div class="flex justify-end gap-2 pt-3 border-t border-brand-100">
        <button type="button" class="btn btn-secondary tap" onclick={() => editDialog.close()}>Batal</button>
        <button type="submit" class="btn tap" disabled={busy}>Simpan perubahan</button>
      </div>
    </form>
  </dialog>
  <dialog bind:this={deleteDialog} class="form-dialog" aria-labelledby="delete-proposal-title">
    <h2 id="delete-proposal-title" class="font-bold text-xl mb-3">Hapus proposal?</h2>
    <p class="muted mb-4">{target?.name} beserta gambar proposal akan dihapus permanen. Proposal yang sudah dipakai pengajuan tidak dapat dihapus agar riwayat tetap utuh.</p>
    {#if error}<div class="toast toast-error dialog-toast" role="alert">{error}</div>{/if}
    <div class="flex justify-end gap-2"><button type="button" class="btn btn-secondary tap" onclick={() => deleteDialog.close()}>Batal</button><button type="button" class="btn btn-danger tap" disabled={busy} onclick={async () => { if (target && await deleteProposal(target.id)) deleteDialog.close(); }}>Hapus proposal</button></div>
  </dialog>
{/if}
