<script lang="ts">
  import type { User } from "../lib/types";
  export let user: User;
  export let busy: boolean;
  export let save: (data: { name: string; email: string; pic_phone: string; position: string; organization_name: string }) => Promise<void>;
  let name = user.name;
  let email = user.email;
  let pic_phone = user.pic_phone || "";
  let position = user.position || "";
  let organization_name = user.organization_name || "";
</script>

<section class="card max-w-2xl mx-auto">
  <h2 class="font-bold text-lg mb-1">Profil pengguna</h2>
  <p class="muted text-sm mb-5">Data ini dipakai untuk pengajuan proposal.</p>
  <form class="space-y-4" onsubmit={(event) => { event.preventDefault(); save({ name, email, pic_phone, position, organization_name }); }}>
    <label class="field">Nama lengkap<input bind:value={name} maxlength="100" required autocomplete="name" /></label>
    <label class="field">Email<input type="email" bind:value={email} maxlength="254" required autocomplete="email" /></label>
    <label class="field">Nomor telepon PIC<input type="tel" bind:value={pic_phone} maxlength="30" required autocomplete="tel" /></label>
    <label class="field">Jabatan<input bind:value={position} maxlength="100" required /></label>
    <label class="field">Nama instansi<input bind:value={organization_name} maxlength="180" required /></label>
    <button class="btn tap" disabled={busy}>Simpan profil</button>
  </form>
</section>
