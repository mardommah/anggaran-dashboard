<script lang="ts">
  import type { Entity } from "../lib/types";

  export let entities: Entity[];
  export let busy: boolean;
  export let error: string;
  export let entityName: string;
  export let entityType: string;
  export let entityAddress: string;
  export let entityPhone: string;
  export let targetYear: number;
  export let createEntity: () => Promise<boolean>;
  export let updateEntity: (id: string, data: { name: string; type: string; address: string; pic_phone: string; target_year: number | null }) => Promise<boolean>;
  export let deleteEntity: (id: string) => Promise<boolean>;
  let createDialog: HTMLDialogElement;
  let editDialog: HTMLDialogElement;
  let deleteDialog: HTMLDialogElement;
  let target: Entity | null = null;
  let editName = "";
  let editType = "perusahaan";
  let editAddress = "";
  let editPhone = "";
  let editYear: number | null = null;
  function startEdit(entity: Entity) {
    target = entity;
    editName = entity.name;
    editType = entity.type || "perusahaan";
    editAddress = entity.address || "";
    editPhone = entity.pic_phone || "";
    editYear = entity.target_year ?? null;
    editDialog.showModal();
  }
  function startDelete(entity: Entity) {
    target = entity;
    deleteDialog.showModal();
  }
  let search = "";
  let type = "";
  let page = 1;
  const pageSize = 10;
  $: filteredEntities = entities.filter((entity) =>
    (!search.trim() || entity.name.toLocaleLowerCase("id").includes(search.trim().toLocaleLowerCase("id"))) &&
    (!type || entity.type === type)
  );
  $: pageCount = Math.max(1, Math.ceil(filteredEntities.length / pageSize));
  $: if (page > pageCount) page = pageCount;
  $: visibleEntities = filteredEntities.slice((page - 1) * pageSize, page * pageSize);
</script>

<section class="card space-y-3">
  <div class="flex flex-wrap items-center justify-between gap-3">
    <h2 class="font-bold">Daftar instansi</h2>
    <button class="btn tap" onclick={() => createDialog.showModal()}>Tambah instansi</button>
  </div>
  <div class="grid gap-3 sm:grid-cols-2">
    <label class="field">Cari nama instansi<input type="search" placeholder="Cari instansi" bind:value={search} oninput={() => page = 1} /></label>
    <label class="field">Jenis<select bind:value={type} onchange={() => page = 1}>
      <option value="">Semua jenis</option>
      <option value="perusahaan">Perusahaan</option>
      <option value="instansi">Instansi</option>
      <option value="individu">Individu</option>
    </select></label>
  </div>
  <p class="text-sm muted" role="status">{filteredEntities.length} instansi ditemukan</p>
  <div class="table-scroll">
    <table class="data-table">
      <thead><tr><th scope="col">Nama instansi</th><th scope="col">Jenis</th><th scope="col">Tahun target</th><th scope="col">Aksi</th></tr></thead>
      <tbody>
        {#each visibleEntities as entity}
          <tr><td class="font-semibold">{entity.name}</td><td>{entity.type || "—"}</td><td>{entity.target_year || "—"}</td><td><div class="flex gap-3 whitespace-nowrap"><button type="button" class="table-action tap" onclick={() => startEdit(entity)}>Edit</button><button type="button" class="table-action table-action-danger tap" onclick={() => startDelete(entity)}>Hapus</button></div></td></tr>
        {:else}
          <tr><td colspan="4" class="muted">Tidak ada instansi sesuai filter.</td></tr>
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

<dialog bind:this={createDialog} class="form-dialog" aria-labelledby="entity-dialog-title">
  <div class="flex items-start justify-between gap-3 mb-5">
    <h2 id="entity-dialog-title" class="font-bold text-xl">Tambah instansi target</h2>
    <button type="button" class="btn btn-secondary tap" aria-label="Tutup" onclick={() => createDialog.close()}>Tutup</button>
  </div>
  {#if error}<div class="toast toast-error dialog-toast" role="alert">{error}</div>{/if}
  <form class="space-y-4" onsubmit={async (event) => {
    event.preventDefault();
    if (await createEntity()) createDialog.close();
  }}>
    <label class="field">Nama<input bind:value={entityName} required /></label>
    <label class="field">Jenis<select bind:value={entityType}>
      <option value="perusahaan">Perusahaan</option>
      <option value="instansi">Instansi</option>
      <option value="individu">Individu</option>
    </select></label>
    <label class="field">Alamat<input bind:value={entityAddress} /></label>
    <label class="field">No. PIC<input type="tel" bind:value={entityPhone} /></label>
    <label class="field">Tahun target<input type="number" min="2020" max="2100" bind:value={targetYear} /></label>
    <div class="flex justify-end gap-2 pt-3 border-t border-brand-100">
      <button type="button" class="btn btn-secondary tap" onclick={() => createDialog.close()}>Batal</button>
      <button type="submit" class="btn tap" disabled={busy}>Simpan instansi</button>
    </div>
  </form>
</dialog>
<dialog bind:this={editDialog} class="form-dialog" aria-labelledby="edit-entity-title">
  <div class="flex items-start justify-between gap-3 mb-5"><h2 id="edit-entity-title" class="font-bold text-xl">Edit instansi</h2><button type="button" class="btn btn-secondary tap" onclick={() => editDialog.close()}>Tutup</button></div>
  {#if error}<div class="toast toast-error dialog-toast" role="alert">{error}</div>{/if}
  <form class="space-y-4" onsubmit={async (event) => {
    event.preventDefault();
    if (target && await updateEntity(target.id, { name: editName, type: editType, address: editAddress, pic_phone: editPhone, target_year: editYear })) editDialog.close();
  }}>
    <label class="field">Nama<input bind:value={editName} maxlength="180" required /></label>
    <label class="field">Jenis<select bind:value={editType}><option value="perusahaan">Perusahaan</option><option value="instansi">Instansi</option><option value="individu">Individu</option></select></label>
    <label class="field">Alamat<input bind:value={editAddress} /></label>
    <label class="field">No. PIC<input type="tel" bind:value={editPhone} maxlength="30" /></label>
    <label class="field">Tahun target<input type="number" min="2020" max="2100" bind:value={editYear} /></label>
    <div class="flex justify-end gap-2 pt-3 border-t border-brand-100"><button type="button" class="btn btn-secondary tap" onclick={() => editDialog.close()}>Batal</button><button type="submit" class="btn tap" disabled={busy}>Simpan perubahan</button></div>
  </form>
</dialog>
<dialog bind:this={deleteDialog} class="form-dialog" aria-labelledby="delete-entity-title">
  <h2 id="delete-entity-title" class="font-bold text-xl mb-3">Hapus instansi?</h2>
  <p class="muted mb-4">{target?.name} akan dihapus. Instansi yang dipakai pengguna atau pengajuan tidak dapat dihapus agar riwayat tetap utuh.</p>
  {#if error}<div class="toast toast-error dialog-toast" role="alert">{error}</div>{/if}
  <div class="flex justify-end gap-2"><button type="button" class="btn btn-secondary tap" onclick={() => deleteDialog.close()}>Batal</button><button type="button" class="btn btn-danger tap" disabled={busy} onclick={async () => { if (target && await deleteEntity(target.id)) deleteDialog.close(); }}>Hapus instansi</button></div>
</dialog>
