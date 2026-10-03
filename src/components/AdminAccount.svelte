<script lang="ts">
  import type { User } from "../lib/types";
  export let user: User;
  export let busy: boolean;
  export let changePassword: (current: string, password: string) => Promise<void>;
  export let saveProfile: (data: { name: string; position: string; pic_phone: string }) => Promise<void>;
  export let changeEmail: (email: string, current: string) => Promise<void>;
  let name = user.name;
  let position = user.position || "";
  let phone = user.pic_phone || "";
  let email = user.email;
  let emailPassword = "";
  let current = "";
  let password = "";
  let confirmation = "";
  let localError = "";
  function submit(event: SubmitEvent) {
    event.preventDefault();
    if (password !== confirmation) {
      localError = "Konfirmasi kata sandi tidak cocok";
      return;
    }
    localError = "";
    changePassword(current, password);
  }
</script>

<div class="max-w-2xl mx-auto space-y-5">
<section class="card space-y-5">
  <div><p class="text-xs font-bold uppercase tracking-wide text-brand-700">Akun Admin Utama</p><h2 class="text-xl font-bold mt-1">Data petugas</h2><p class="text-sm muted mt-1">Identitas petugas yang mengelola proposal dan hasil follow up.</p></div>
  <form class="space-y-4" onsubmit={(event) => { event.preventDefault(); saveProfile({ name, position, pic_phone: phone }); }}>
    <label class="field">Nama lengkap<input bind:value={name} maxlength="100" autocomplete="name" required /></label>
    <label class="field">Jabatan<input bind:value={position} maxlength="100" required /></label>
    <label class="field">Nomor telepon<input type="tel" bind:value={phone} minlength="6" maxlength="30" autocomplete="tel" required /></label>
    <button class="btn tap" disabled={busy}>Simpan data petugas</button>
  </form>
</section>
<section class="card space-y-5">
  <div><h2 class="text-xl font-bold">Email login</h2><p class="text-sm muted mt-1">Ganti email dengan kata sandi saat ini. Semua sesi akan keluar setelah disimpan.</p></div>
  <form class="space-y-4" onsubmit={(event) => { event.preventDefault(); changeEmail(email, emailPassword); }}>
    <label class="field">Email petugas<input type="email" bind:value={email} maxlength="254" autocomplete="email" required /></label>
    <label class="field">Kata sandi saat ini<input type="password" bind:value={emailPassword} autocomplete="current-password" required /></label>
    <button class="btn tap" disabled={busy || email === user.email}>Ganti email</button>
  </form>
</section>
<section class="card space-y-5">
  <div><p class="text-xs font-bold uppercase tracking-wide text-brand-700">Akun Admin Utama</p><h2 class="text-xl font-bold mt-1">Ganti kata sandi</h2><p class="text-sm muted mt-1">Semua sesi akan keluar setelah kata sandi berhasil diganti.</p></div>
  {#if localError}<p class="error text-sm" role="alert">{localError}</p>{/if}
  <form class="space-y-4" onsubmit={submit}>
    <label class="field">Kata sandi saat ini<input type="password" bind:value={current} autocomplete="current-password" required /></label>
    <label class="field">Kata sandi baru<input type="password" bind:value={password} autocomplete="new-password" minlength="8" required /></label>
    <label class="field">Ulangi kata sandi baru<input type="password" bind:value={confirmation} autocomplete="new-password" minlength="8" required /></label>
    <p class="text-xs muted">Minimal 8 karakter, berisi huruf, angka, dan simbol.</p>
    <button class="btn tap" disabled={busy}>Simpan kata sandi</button>
  </form>
</section>
</div>
