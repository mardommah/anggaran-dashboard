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
  let createDialog: HTMLDialogElement;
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
    <h2 class="font-bold">Daftar entitas</h2>
    <button class="btn tap" onclick={() => createDialog.showModal()}>Tambah entitas</button>
  </div>
  <div class="grid gap-3 sm:grid-cols-2">
    <label class="field">Cari nama entitas<input type="search" placeholder="Cari entitas" bind:value={search} oninput={() => page = 1} /></label>
    <label class="field">Jenis<select bind:value={type} onchange={() => page = 1}>
      <option value="">Semua jenis</option>
      <option value="perusahaan">Perusahaan</option>
      <option value="instansi">Instansi</option>
      <option value="individu">Individu</option>
    </select></label>
  </div>
  <p class="text-sm muted" role="status">{filteredEntities.length} entitas ditemukan</p>
  <div class="table-scroll">
    <table class="data-table">
      <thead><tr><th scope="col">Nama entitas</th><th scope="col">Jenis</th><th scope="col">Tahun target</th></tr></thead>
      <tbody>
        {#each visibleEntities as entity}
          <tr><td class="font-semibold">{entity.name}</td><td>{entity.type || "—"}</td><td>{entity.target_year || "—"}</td></tr>
        {:else}
          <tr><td colspan="3" class="muted">Tidak ada entitas sesuai filter.</td></tr>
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
    <h2 id="entity-dialog-title" class="font-bold text-xl">Tambah entitas target</h2>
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
      <button type="submit" class="btn tap" disabled={busy}>Simpan entitas</button>
    </div>
  </form>
</dialog>
