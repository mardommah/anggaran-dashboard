<script lang="ts">
  export let email: string;
  export let password: string;
  export let error: string;
  export let busy: boolean;
  export let login: () => Promise<void>;
</script>

<main class="min-h-screen p-4 grid place-items-center">
  <form
    class="card w-full max-w-md space-y-5"
    onsubmit={(e) => {
      e.preventDefault();
      login();
    }}
  >
    <div>
      <img src="/logo.svg" alt="Anggaran" class="w-48 h-auto mb-5" />
      <h1 class="text-2xl font-bold mt-1">Masuk</h1>
      <p class="muted mt-1">
        Kelola proposal dan anggaran dalam satu tempat.
      </p>
    </div>
    <label class="field"
      >Email<input
        type="email"
        bind:value={email}
        required
        autocomplete="username"
      /></label
    ><label class="field"
      >Kata sandi<input
        type="password"
        bind:value={password}
        required
        autocomplete="current-password"
      /></label
    >{#if error}<p class="error" role="alert">{error}</p>{/if}<button
      class="btn tap w-full"
      disabled={busy}>Masuk</button
    >
  </form>
</main>
