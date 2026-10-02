<script lang="ts">
import type { Application, Proposal } from "../lib/types";
  import { dateTime, money } from "../lib/format";

  export let applications: Application[];
  export let proposals: Proposal[];
  export let open: (id: string) => Promise<void>;
  export let startApplication: (id: string) => void;
  export let selectedProposalId: string;
  export let clearSelection: () => void;
  let search = "";
  let status = "";
  let page = 1;
  const pageSize = 10;
  const labels: Record<string, string> = { draft: "Draf", submitted: "Diajukan", revision_requested: "Perlu revisi", approved: "Disetujui", rejected: "Ditolak" };
  $: selectedProposal = proposals.find((item) => item.id === selectedProposalId);
  $: pending = applications.some((item) => item.proposal_id === selectedProposalId && ["draft", "submitted", "revision_requested"].includes(item.status));
  $: filtered = applications.filter((item) =>
    (!selectedProposalId || item.proposal_id === selectedProposalId) &&
    (!search.trim() || (item.proposal_name || "Proposal lama").toLocaleLowerCase("id").includes(search.trim().toLocaleLowerCase("id"))) &&
    (!status || item.status === status)
  );
  $: pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  $: if (page > pageCount) page = pageCount;
  $: visible = filtered.slice((page - 1) * pageSize, page * pageSize);
</script>

<section class="space-y-5">
  <div class="rounded-2xl border border-brand-200 bg-gradient-to-r from-brand-50 to-brand-100 text-brand-950 p-6 sm:p-8">
    <p class="text-xs font-bold uppercase tracking-[.16em] text-brand-800">Pengajuan saya</p>
    <h2 class="text-2xl font-bold mt-2">Status proposal</h2>
    <p class="text-brand-800 mt-2">Lihat progres dan keputusan setiap pengajuan Anda.</p>
  </div>
  {#if selectedProposal}
    <div class="card flex flex-wrap items-center justify-between gap-4">
      <div><p class="text-xs font-bold uppercase tracking-wide text-brand-700">Proposal dipilih</p><h3 class="text-lg font-bold">{selectedProposal.name}</h3><p class="text-sm muted">{pending ? "Pengajuan masih diproses. Buka detail untuk melihat status." : selectedProposal.effective_status === "active" ? "Anda dapat membuat pengajuan baru." : "Proposal tidak aktif untuk pengajuan baru."}</p></div>
      <div class="flex flex-wrap gap-2">{#if !pending && selectedProposal.effective_status === "active"}<button class="btn tap" onclick={() => startApplication(selectedProposalId)}>Ajukan proposal</button>{/if}<button class="btn btn-secondary tap" onclick={clearSelection}>Semua pengajuan</button></div>
    </div>
  {/if}
  <div class="card grid gap-3 sm:grid-cols-2">
    <label class="field">Cari nama proposal<input type="search" bind:value={search} oninput={() => page = 1} placeholder="Nama proposal" /></label>
    <label class="field">Status<select bind:value={status} onchange={() => page = 1}><option value="">Semua status</option>{#each Object.entries(labels) as [value, label]}<option {value}>{label}</option>{/each}</select></label>
  </div>
  <p class="text-sm muted" role="status">{filtered.length} pengajuan ditemukan</p>
  <div class="grid gap-4 md:grid-cols-2">
    {#each visible as item}
      <article class="card space-y-4">
        <div class="flex items-start justify-between gap-3"><div><h3 class="font-bold text-lg">{item.proposal_name || "Proposal lama"}</h3><p class="text-sm muted">{item.entity_name}</p></div><span class="rounded-full px-3 py-1 text-xs font-bold whitespace-nowrap {item.status === 'approved' ? 'bg-green-50 text-status-success' : item.status === 'rejected' ? 'bg-red-50 text-status-error' : 'bg-amber-50 text-status-pending'}">{labels[item.status] || item.status}</span></div>
        <div class="grid grid-cols-2 gap-3 text-sm"><div><p class="muted">Dibuat</p><p class="font-medium">{item.created_at ? dateTime(item.created_at) : "—"}</p></div><div><p class="muted">Revisi</p><p class="font-medium">{item.revision_no}</p></div></div>
        {#if item.realized_amount_idr != null}<p class="text-sm">Realisasi: <strong>{money(item.realized_amount_idr)}</strong></p>{/if}
        <button class="btn btn-secondary tap w-full" onclick={() => open(item.id)}>Lihat detail dan progres</button>
      </article>
    {:else}<div class="card md:col-span-2 text-center py-10"><p class="font-semibold">Belum ada pengajuan sesuai filter.</p><p class="muted text-sm mt-1">{selectedProposal ? "Klik Ajukan proposal untuk memulai." : "Pilih proposal aktif untuk membuat pengajuan baru."}</p></div>{/each}
  </div>
  {#if pageCount > 1}<div class="flex items-center justify-between gap-3"><button class="btn btn-secondary tap" disabled={page === 1} onclick={() => page--}>Sebelumnya</button><span class="text-sm muted">Halaman {page} dari {pageCount}</span><button class="btn btn-secondary tap" disabled={page === pageCount} onclick={() => page++}>Berikutnya</button></div>{/if}
</section>
