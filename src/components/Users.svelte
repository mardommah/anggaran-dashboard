<script lang="ts">
  import type { User } from "../lib/types";

  export let users: User[];
  export let busy: boolean;
  export let newName: string;
  export let newEmail: string;
  export let newPassword: string;
  export let createUser: () => Promise<void>;
</script>

<section class="card">
  <h2 class="font-bold mb-3">Buat admin user</h2>
  <form
    class="grid gap-3 md:grid-cols-2"
    onsubmit={(e) => {
      e.preventDefault();
      createUser();
    }}
  >
    <label class="field"
      >Nama<input bind:value={newName} required /></label
    ><label class="field"
      >Email<input
        type="email"
        bind:value={newEmail}
        required
      /></label
    ><label class="field"
      >Kata sandi awal<input
        type="password"
        bind:value={newPassword}
        minlength="8"
        required
      /></label
    ><button class="btn self-end tap" disabled={busy}
      >Buat akun</button
    >
  </form>
</section>
<section class="card">
  <h2 class="font-bold">Pengguna</h2>
  {#each users as user}<p class="py-2 border-b border-slate-100">
      {user.name} · {user.email} · {user.role}
    </p>{/each}
</section>
