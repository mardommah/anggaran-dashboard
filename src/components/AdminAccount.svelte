<script lang="ts">
  export let busy: boolean;
  export let changePassword: (current: string, password: string) => Promise<void>;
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

<section class="card max-w-2xl mx-auto space-y-5">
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
