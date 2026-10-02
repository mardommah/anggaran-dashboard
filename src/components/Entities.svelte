<script lang="ts">
  import type { Entity } from "../lib/types";

  export let entities: Entity[];
  export let busy: boolean;
  export let entityName: string;
  export let entityType: string;
  export let entityAddress: string;
  export let entityPhone: string;
  export let targetYear: number;
  export let createEntity: () => Promise<void>;
</script>

<section class="card">
  <h2 class="font-bold mb-3">Tambah entitas target</h2>
  <form
    class="grid gap-3 md:grid-cols-2"
    onsubmit={(e) => {
      e.preventDefault();
      createEntity();
    }}
  >
    <label class="field"
      >Nama<input bind:value={entityName} required /></label
    ><label class="field"
      >Jenis<select bind:value={entityType}
        ><option value="perusahaan">Perusahaan</option><option
          value="instansi">Instansi</option
        ><option value="individu">Individu</option></select
      ></label
    ><label class="field"
      >Alamat<input bind:value={entityAddress} /></label
    ><label class="field"
      >No. PIC<input type="tel" bind:value={entityPhone} /></label
    ><label class="field"
      >Tahun target<input
        type="number"
        min="2020"
        max="2100"
        bind:value={targetYear}
      /></label
    ><button class="btn self-end tap" disabled={busy}
      >Simpan entitas</button
    >
  </form>
</section>
<section class="card">
  <h2 class="font-bold mb-3">Daftar entitas</h2>
  <div class="space-y-2">
    {#each entities as entity}<p
        class="border-b border-slate-100 py-2"
      >
        {entity.name}
      </p>{/each}
  </div>
</section>
