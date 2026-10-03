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
  const tabs = [
    { id: "profile", label: "Data petugas" },
    { id: "email", label: "Email login" },
    { id: "password", label: "Ganti kata sandi" },
  ] as const;
  type AccountTab = (typeof tabs)[number]["id"];
  let activeTab: AccountTab = "profile";
  function handleTabKeydown(event: KeyboardEvent, index: number) {
    const next = event.key === "ArrowRight" ? (index + 1) % tabs.length
      : event.key === "ArrowLeft" ? (index + tabs.length - 1) % tabs.length
      : event.key === "Home" ? 0 : event.key === "End" ? tabs.length - 1 : -1;
    if (next < 0) return;
    event.preventDefault();
    activeTab = tabs[next].id;
    document.getElementById(`account-tab-${activeTab}`)?.focus();
  }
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

<div class="max-w-2xl mx-auto space-y-4">
<div class="card p-2 sm:p-2">
  <div class="grid grid-cols-3 gap-1" role="tablist" aria-label="Pengaturan akun admin">
    {#each tabs as tab, index}
      <button type="button" role="tab" id={`account-tab-${tab.id}`} aria-controls={`account-panel-${tab.id}`} aria-selected={activeTab === tab.id} tabindex={activeTab === tab.id ? 0 : -1} class="tap rounded-lg px-2 py-2.5 text-center text-xs font-semibold transition-colors sm:text-sm {activeTab === tab.id ? 'bg-brand-700 text-white shadow-sm md:bg-accent md:text-brand-950' : 'text-brand-700 hover:bg-brand-50'}" onclick={() => activeTab = tab.id} onkeydown={(event) => handleTabKeydown(event, index)}>{tab.label}</button>
    {/each}
  </div>
</div>
{#if activeTab === "profile"}<div id="account-panel-profile" role="tabpanel" aria-labelledby="account-tab-profile" tabindex="0" class="card space-y-5">
  <div><p class="text-xs font-bold uppercase tracking-wide text-brand-700">Akun Admin Utama</p><h2 class="text-xl font-bold mt-1">Data petugas</h2><p class="text-sm muted mt-1">Identitas petugas yang mengelola proposal dan hasil follow up.</p></div>
  <form class="space-y-4" onsubmit={(event) => { event.preventDefault(); saveProfile({ name, position, pic_phone: phone }); }}>
    <label class="field">Nama lengkap<input bind:value={name} maxlength="100" autocomplete="name" required /></label>
    <label class="field">Jabatan<input bind:value={position} maxlength="100" required /></label>
    <label class="field">Nomor telepon<input type="tel" bind:value={phone} minlength="6" maxlength="30" autocomplete="tel" required /></label>
    <button class="btn tap" disabled={busy}>Simpan data petugas</button>
  </form>
</div>{/if}
{#if activeTab === "email"}<div id="account-panel-email" role="tabpanel" aria-labelledby="account-tab-email" tabindex="0" class="card space-y-5">
  <div><h2 class="text-xl font-bold">Email login</h2><p class="text-sm muted mt-1">Ganti email dengan kata sandi saat ini. Semua sesi akan keluar setelah disimpan.</p></div>
  <form class="space-y-4" onsubmit={(event) => { event.preventDefault(); changeEmail(email, emailPassword); }}>
    <label class="field">Email petugas<input type="email" bind:value={email} maxlength="254" autocomplete="email" required /></label>
    <label class="field">Kata sandi saat ini<input type="password" bind:value={emailPassword} autocomplete="current-password" required /></label>
    <button class="btn tap" disabled={busy || email === user.email}>Ganti email</button>
  </form>
</div>{/if}
{#if activeTab === "password"}<div id="account-panel-password" role="tabpanel" aria-labelledby="account-tab-password" tabindex="0" class="card space-y-5">
  <div><p class="text-xs font-bold uppercase tracking-wide text-brand-700">Akun Admin Utama</p><h2 class="text-xl font-bold mt-1">Ganti kata sandi</h2><p class="text-sm muted mt-1">Semua sesi akan keluar setelah kata sandi berhasil diganti.</p></div>
  {#if localError}<p class="error text-sm" role="alert">{localError}</p>{/if}
  <form class="space-y-4" onsubmit={submit}>
    <label class="field">Kata sandi saat ini<input type="password" bind:value={current} autocomplete="current-password" required /></label>
    <label class="field">Kata sandi baru<input type="password" bind:value={password} autocomplete="new-password" minlength="8" required /></label>
    <label class="field">Ulangi kata sandi baru<input type="password" bind:value={confirmation} autocomplete="new-password" minlength="8" required /></label>
    <p class="text-xs muted">Minimal 8 karakter, berisi huruf, angka, dan simbol.</p>
    <button class="btn tap" disabled={busy}>Simpan kata sandi</button>
  </form>
</div>{/if}
</div>
