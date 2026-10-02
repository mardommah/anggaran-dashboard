<script lang="ts">
  import { money } from "../lib/format";
  import type { Application, Entity } from "../lib/types";

  export let selected: Application | null;
  export let applications: Application[];
  export let entities: Entity[];
  export let isAdmin: boolean;
  export let busy: boolean;
  export let proposalEntity: string;
  export let proposalDate: string;
  export let decision: string;
  export let reason: string;
  export let followStage: number;
  export let followDate: string;
  export let followNote: string;
  export let amount: string;
  export let realizationDate: string;
  export let close: () => void;
  export let open: (id: string) => Promise<void>;
  export let createApplication: () => Promise<void>;
  export let upload: (event: Event, kind?: string) => Promise<void>;
  export let action: (path: string, data?: unknown) => Promise<void>;
</script>

{#if selected}<button
    class="btn-secondary btn"
    onclick={close}>Kembali</button
  >
  <section class="card space-y-4">
    <div>
      <h2 class="font-bold text-xl">{selected.entity_name}</h2>
      <p class="muted">
        Status: {selected.status} · Revisi {selected.revision_no}
      </p>
    </div>
    <div>
      <h3 class="font-semibold mb-2">Berkas</h3>
      {#each selected.attachments || [] as attachment}<a
          class="block text-teal-700 underline py-1"
          href="/api/attachments/{attachment.id}"
          target="_blank"
          rel="noreferrer"
          >{attachment.purpose} · revisi {attachment.revision_no}</a
        >{/each}{#if ["draft", "revision_requested"].includes(selected.status)}<label
          class="field mt-3"
          >Unggah foto bukti, maksimal 5 MB setelah kompresi<input
            type="file"
            accept="image/*,.heic,.heif"
            onchange={upload}
            disabled={busy}
          /></label
        >{/if}
    </div>
    {#if selected.status === "draft"}<button
        class="btn tap"
        disabled={busy}
        onclick={() => action("/submit")}>Kirim pengajuan</button
      >{/if}{#if selected.status === "revision_requested"}<button
        class="btn tap"
        disabled={busy}
        onclick={() => action("/resubmit")}>Kirim revisi</button
      >{/if}
  </section>
  {#if isAdmin && selected.status === "submitted"}<section
      class="card space-y-3"
    >
      <h3 class="font-bold">Keputusan</h3>
      <label class="field"
        >Hasil<select bind:value={decision}
          ><option value="approved">Setujui</option><option
            value="revision_requested">Minta revisi</option
          ><option value="rejected">Tolak</option></select
        ></label
      ><label class="field"
        >Alasan / catatan<textarea bind:value={reason} rows="3"
        ></textarea></label
      ><button
        class="btn tap"
        disabled={busy}
        onclick={() => action("/decision", { decision, reason })}
        >Simpan keputusan</button
      >
    </section>{/if}
  {#if isAdmin}<section class="grid md:grid-cols-2 gap-4">
      <form
        class="card space-y-3"
        onsubmit={(e) => {
          e.preventDefault();
          action("/follow-ups", {
            stage: followStage,
            occurred_at: followDate,
            note: followNote,
          });
        }}
      >
        <h3 class="font-bold">Follow up</h3>
        <label class="field"
          >Tahap<select bind:value={followStage}
            ><option value={1}>1</option><option value={2}>2</option
            ><option value={3}>3</option></select
          ></label
        ><label class="field"
          >Tanggal<input
            type="date"
            bind:value={followDate}
            required
          /></label
        ><label class="field"
          >Catatan<textarea bind:value={followNote} required
          ></textarea></label
        ><button class="btn tap" disabled={busy}>Simpan</button>
      </form>
      <form
        class="card space-y-3"
        onsubmit={(e) => {
          e.preventDefault();
          action("/realizations", {
            amount_idr: Number(amount),
            occurred_at: realizationDate,
          });
        }}
      >
        <h3 class="font-bold">Realisasi sumbangan</h3>
        {#if selected.status === "approved"}<label class="field"
            >Bukti realisasi<input
              type="file"
              accept="image/*,.heic,.heif"
              onchange={(e) => upload(e, "realisasi")}
              disabled={busy}
            /></label
          >{/if}<label class="field"
          >Nominal Rp<input
            type="number"
            min="0"
            step="1"
            bind:value={amount}
            required
          /></label
        ><label class="field"
          >Tanggal<input
            type="date"
            bind:value={realizationDate}
            required
          /></label
        ><button
          class="btn tap"
          disabled={busy || selected.status !== "approved"}
          >Simpan</button
        >
      </form>
    </section>{/if}
  <section class="card">
    <h3 class="font-bold mb-3">Timeline</h3>
    <ol class="border-l-2 border-teal-300 pl-4 space-y-3">
      {#each selected.events || [] as event}<li>
          <p class="font-semibold">{event.kind}</p>
          <p class="text-sm muted">
            {event.note} · {new Date(
              event.created_at + "Z",
            ).toLocaleString("id-ID")}
          </p>
        </li>{/each}
    </ol>
    <h3 class="font-bold mt-5">Follow up</h3>
    {#each selected.followUps || [] as follow}<p class="text-sm py-1">
        {follow.stage}. {follow.occurred_at} · {follow.note}
      </p>{/each}
    <h3 class="font-bold mt-5">Realisasi</h3>
    {#each selected.realizations || [] as realization}<p
        class="text-sm py-1"
      >
        {realization.occurred_at} · {money(realization.amount_idr)}
      </p>{/each}
  </section>
{:else}<section class="card">
    <h2 class="font-bold mb-3">Pengajuan baru</h2>
    <form
      class="grid gap-3 md:grid-cols-3"
      onsubmit={(e) => {
        e.preventDefault();
        createApplication();
      }}
    >
      <label class="field"
        >Entitas<select bind:value={proposalEntity} required
          ><option value="">Pilih entitas</option
          >{#each entities as entity}<option value={entity.id}
              >{entity.name}</option
            >{/each}</select
        ></label
      ><label class="field"
        >Tanggal proposal masuk<input
          type="date"
          bind:value={proposalDate}
        /></label
      ><button class="btn tap self-end" disabled={busy}
        >Buat draf</button
      >
    </form>
  </section>
  <section class="space-y-2">
    <h2 class="font-bold">Daftar pengajuan</h2>
    {#each applications as proposal}<button
        class="card block w-full text-left tap"
        onclick={() => open(proposal.id)}
        ><span class="font-semibold">{proposal.entity_name}</span
        ><span class="block text-sm muted"
          >{proposal.status} · Revisi {proposal.revision_no} · {proposal.proposal_received_at ||
            "Tanggal belum diisi"}</span
        ></button
      >{:else}<p class="muted">Belum ada pengajuan.</p>{/each}
  </section>{/if}
