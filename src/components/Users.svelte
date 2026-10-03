<script lang="ts">
  import type { User } from "../lib/types";

  export let users: User[];
  export let busy: boolean;
  export let error: string;
  export let newName: string;
  export let newEmail: string;
  export let newPhone: string;
  export let createUser: () => Promise<boolean>;
  export let updateUser: (id: string, data: { name: string; email: string; pic_phone: string; active: boolean }) => Promise<boolean>;
  export let deleteUser: (id: string) => Promise<boolean>;
  let createDialog: HTMLDialogElement;
  let editDialog: HTMLDialogElement;
  let deleteDialog: HTMLDialogElement;
  let target: User | null = null;
  let editName = "";
  let editEmail = "";
  let editPhone = "";
  let editActive = true;
  function startEdit(user: User) {
    target = user;
    editName = user.name;
    editEmail = user.email;
    editPhone = user.pic_phone || "";
    editActive = !!user.active;
    editDialog.showModal();
  }
  function startDelete(user: User) {
    target = user;
    deleteDialog.showModal();
  }
  let search = "";
  let role = "";
  let status = "";
  let page = 1;
  const pageSize = 10;
  $: filteredUsers = users.filter((user) => {
    const query = search.trim().toLocaleLowerCase("id");
    if (query && !`${user.name} ${user.email} ${user.pic_phone || ""}`.toLocaleLowerCase("id").includes(query)) return false;
    if (role && user.role !== role) return false;
    if (status && (user.active ? "active" : "inactive") !== status) return false;
    return true;
  });
  $: pageCount = Math.max(1, Math.ceil(filteredUsers.length / pageSize));
  $: if (page > pageCount) page = pageCount;
  $: visibleUsers = filteredUsers.slice((page - 1) * pageSize, page * pageSize);
</script>

<section class="card space-y-4">
  <div class="flex flex-wrap items-center justify-between gap-3">
    <h2 class="font-bold">Pengguna</h2>
    <button class="btn tap" onclick={() => createDialog.showModal()}>Tambah pengguna</button>
  </div>
  <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
    <label class="field">Cari nama, email, atau telepon<input type="search" placeholder="Cari pengguna" bind:value={search} oninput={() => page = 1} /></label>
    <label class="field">Peran<select bind:value={role} onchange={() => page = 1}>
      <option value="">Semua peran</option>
      <option value="admin">Admin utama</option>
      <option value="user">Pengguna</option>
    </select></label>
    <label class="field">Status<select bind:value={status} onchange={() => page = 1}>
      <option value="">Semua status</option>
      <option value="active">Aktif</option>
      <option value="inactive">Nonaktif</option>
    </select></label>
  </div>
  <p class="text-sm muted" role="status">{filteredUsers.length} pengguna ditemukan</p>
  <div class="table-scroll">
    <table class="data-table">
      <thead><tr><th scope="col">Nama</th><th scope="col">Email</th><th scope="col">Telepon</th><th scope="col">Peran</th><th scope="col">Status</th><th scope="col">Aksi</th></tr></thead>
      <tbody>
        {#each visibleUsers as user}
          <tr><td class="font-semibold">{user.name}</td><td>{user.email || "—"}</td><td>{user.pic_phone || "—"}</td><td>{user.role === "admin" ? "Admin utama" : "Pengguna"}</td><td>{user.active ? "Aktif" : "Nonaktif"}</td>
            <td>{#if user.role === "user"}<div class="flex gap-3 whitespace-nowrap">
              <button class="table-action tap" onclick={() => startEdit(user)}>Edit</button>
              {#if user.active}<button class="table-action table-action-danger tap" onclick={() => startDelete(user)}>Hapus</button>{/if}
            </div>{:else}—{/if}</td>
          </tr>
        {:else}
          <tr><td colspan="6" class="muted">Tidak ada pengguna sesuai filter.</td></tr>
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

<dialog bind:this={createDialog} class="form-dialog" aria-labelledby="user-dialog-title">
  <div class="flex items-start justify-between gap-3 mb-5">
    <h2 id="user-dialog-title" class="font-bold text-xl">Tambah pengguna</h2>
    <button type="button" class="btn btn-secondary tap" aria-label="Tutup" onclick={() => createDialog.close()}>Tutup</button>
  </div>
  {#if error}<div class="toast toast-error dialog-toast" role="alert">{error}</div>{/if}
  <form class="space-y-4" onsubmit={async (event) => {
    event.preventDefault();
    if (await createUser()) createDialog.close();
  }}>
    <label class="field">Nama<input bind:value={newName} required /></label>
    <label class="field">Email (opsional)<input type="email" bind:value={newEmail} /></label>
    <label class="field">Nomor telepon (opsional)<input type="tel" bind:value={newPhone} /></label>
    <div class="flex justify-end gap-2 pt-3 border-t border-brand-100">
      <button type="button" class="btn btn-secondary tap" onclick={() => createDialog.close()}>Batal</button>
      <button type="submit" class="btn tap" disabled={busy}>Simpan pengguna</button>
    </div>
  </form>
</dialog>

<dialog bind:this={editDialog} class="form-dialog" aria-labelledby="edit-user-dialog-title">
  <div class="flex items-start justify-between gap-3 mb-5">
    <h2 id="edit-user-dialog-title" class="font-bold text-xl">Edit pengguna</h2>
    <button type="button" class="btn btn-secondary tap" aria-label="Tutup" onclick={() => editDialog.close()}>Tutup</button>
  </div>
  {#if error}<div class="toast toast-error dialog-toast" role="alert">{error}</div>{/if}
  <form class="space-y-4" onsubmit={async (event) => {
    event.preventDefault();
    if (target && await updateUser(target.id, { name: editName, email: editEmail, pic_phone: editPhone, active: editActive })) editDialog.close();
  }}>
    <label class="field">Nama<input bind:value={editName} required /></label>
    <label class="field">Email (opsional)<input type="email" bind:value={editEmail} /></label>
    <label class="field">Nomor telepon (opsional)<input type="tel" bind:value={editPhone} /></label>
    <label class="field">Status<select bind:value={editActive}><option value={true}>Aktif</option><option value={false}>Nonaktif</option></select></label>
    <div class="flex justify-end gap-2 pt-3 border-t border-brand-100">
      <button type="button" class="btn btn-secondary tap" onclick={() => editDialog.close()}>Batal</button>
      <button type="submit" class="btn tap" disabled={busy}>Simpan perubahan</button>
    </div>
  </form>
</dialog>

<dialog bind:this={deleteDialog} class="form-dialog" aria-labelledby="delete-user-dialog-title">
  <h2 id="delete-user-dialog-title" class="font-bold text-xl mb-3">Hapus akses pengguna?</h2>
  <p class="muted mb-4">{target?.name} tidak dapat masuk setelah dihapus. Riwayat pengajuan tetap tersimpan. Akun dapat diaktifkan lagi melalui Edit.</p>
  {#if error}<div class="toast toast-error dialog-toast" role="alert">{error}</div>{/if}
  <div class="flex justify-end gap-2">
    <button type="button" class="btn btn-secondary tap" onclick={() => deleteDialog.close()}>Batal</button>
    <button type="button" class="btn btn-danger tap" disabled={busy} onclick={async () => { if (target && await deleteUser(target.id)) deleteDialog.close(); }}>Hapus akses</button>
  </div>
</dialog>
