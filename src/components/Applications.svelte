<script lang="ts">
  import { onMount } from "svelte";
  import { money, dateTime } from "../lib/format";
  import type { Application, Entity, Proposal } from "../lib/types";
  import FilePicker from "./FilePicker.svelte";

  export let selected: Application | null;
  export let applications: Application[];
  export let entities: Entity[];
  export let proposals: Proposal[];
  export let isAdmin: boolean;
  export let organizationName: string;
  export let busy: boolean;
  export let error: string;
  export let proposalEntity: string;
  export let proposalId: string;
  export let proposalDate: string;
  export let openCreate: boolean;
  export let opened: () => void;
  export let decision: string;
  export let reason: string;
  export let followDate: string;
  export let followNote: string;
  export let amount: string;
  export let realizationDate: string;
  export let close: () => void;
  export let open: (id: string) => Promise<void>;
  export let createApplication: () => Promise<void>;
  export let upload: (event: Event, kind?: string) => Promise<void>;
  export let action: (path: string, data?: unknown, method?: string) => Promise<void>;
  let createDialog: HTMLDialogElement;
  let previewDialog: HTMLDialogElement;
  let previewId = "";
  let previewLabel = "";
  function preview(id: string, label: string) {
    previewId = id;
    previewLabel = label;
    previewDialog.showModal();
  }
  let searchName = "";
  let statusFilter = "";
  let minAmount = "";
  let maxAmount = "";
  let fromDate = "";
  let toDate = "";
  let page = 1;
  let realizationKind: "money" | "service" | "goods" = "money";
  let realizationDescription = "";
  let reviewNote = "";
  let followDue = "";
  let nextDue = "";
  let extendDue = "";
  const pageSize = 10;
  const statusLabels: Record<string, string> = {
    draft: "Draf",
    submitted: "Diajukan",
    revision_requested: "Perlu revisi",
    approved: "Disetujui",
    rejected: "Ditolak",
  };
  $: filteredApplications = applications.filter((proposal) => {
    if (searchName && !proposal.entity_name.toLocaleLowerCase("id").includes(searchName.trim().toLocaleLowerCase("id"))) return false;
    if (statusFilter && proposal.status !== statusFilter) return false;
    const amount = proposal.realized_amount_idr;
    if (minAmount !== "" && (amount == null || amount < Number(minAmount))) return false;
    if (maxAmount !== "" && (amount == null || amount > Number(maxAmount))) return false;
    const date = proposal.proposal_received_at;
    if (fromDate && (!date || date < fromDate)) return false;
    if (toDate && (!date || date > toDate)) return false;
    return true;
  });
  $: pageCount = Math.max(1, Math.ceil(filteredApplications.length / pageSize));
  $: if (page > pageCount) page = pageCount;
  $: visibleApplications = filteredApplications.slice((page - 1) * pageSize, page * pageSize);
  function clearFilters() {
    searchName = statusFilter = minAmount = maxAmount = fromDate = toDate = "";
    page = 1;
  }
  onMount(() => {
    if (openCreate && !selected) {
      createDialog.showModal();
      opened();
    }
  });
</script>

{#if selected}<button
    class="btn-secondary btn"
    onclick={close}>← Kembali ke daftar</button
  >
  <div class="space-y-5">
  <section class="card">
    <p class="text-xs uppercase tracking-[.16em] font-bold text-brand-700 mb-1">Timeline</p>
    <h3 class="font-bold text-lg mb-5">Progres pengajuan</h3>
    <ol class="space-y-0" aria-label="Progres pengajuan">
      {#each ["draft", "submitted", "follow_up_1", "follow_up_2", "follow_up_3", "decision", "realization"] as stage, index}
        {@const event = stage === "submitted" ? selected.events?.find((item) => item.kind === "submitted") : stage === "decision" ? selected.events?.filter((item) => ["approved", "rejected", "revision_requested"].includes(item.kind)).slice(-1)[0] : null}
        {@const follow = stage.startsWith("follow_up_") ? selected.followUps?.find((item) => item.stage === Number(stage.slice(-1))) : null}
        {@const finished = ["approved", "rejected"].includes(selected.status)}
        {@const skipped = stage.startsWith("follow_up_") && !follow && finished}
        {@const reached = index === 0 || !!event || !!follow || !!skipped || (stage === "realization" && !!selected.realizations?.length)}
        {@const nextStageReached = index === 0 ? !!selected.events?.some((item) => item.kind === "submitted") : index < 4 ? !!selected.followUps?.find((item) => item.stage === index) || finished : index === 4 ? !!selected.events?.some((item) => ["approved", "rejected"].includes(item.kind)) : !!selected.realizations?.length}
        {@const progressColor = selected.status === "rejected" ? "red" : selected.status === "approved" ? "green" : "brand"}
        <li class="flex gap-3 min-h-20">
          <div class="flex flex-col items-center" aria-hidden="true"><span class="grid place-items-center w-8 h-8 shrink-0 rounded-full border-2 font-bold {reached ? progressColor === 'red' ? 'border-status-error bg-status-error text-white' : progressColor === 'green' ? 'border-status-success bg-status-success text-white' : 'border-brand-700 bg-brand-700 text-white' : 'border-slate-300 bg-white text-slate-400'}">{skipped ? "–" : reached ? "✓" : index + 1}</span>{#if index < 6}<span class="w-0.5 grow my-1 {nextStageReached ? progressColor === 'red' ? 'bg-status-error' : progressColor === 'green' ? 'bg-status-success' : 'bg-brand-600' : 'bg-slate-200'}"></span>{/if}</div>
          <div class="pb-5"><p class="font-semibold {reached ? 'text-brand-950' : 'text-slate-400'}">{stage === "draft" ? "Draf dibuat" : stage === "submitted" ? "Pengajuan dikirim" : stage.startsWith("follow_up_") ? `Follow up ${stage.slice(-1)}` : stage === "decision" ? "Keputusan" : "Realisasi"}</p>
            {#if stage === "draft"}<p class="text-xs muted">{selected.created_at ? dateTime(selected.created_at) : "Dibuat"}</p>
            {:else if event}<p class="text-sm muted">{event.kind === "approved" ? "Disetujui" : event.kind === "rejected" ? "Ditolak" : event.kind === "revision_requested" ? "Perlu revisi" : event.note}</p><time class="text-xs muted">{dateTime(event.created_at)}</time>
            {:else if follow}<p class="text-sm muted">{follow.status === "approved" ? "Bukti diterima" : follow.status === "rejected" ? "Bukti ditolak" : `Menunggu bukti hingga ${follow.due_on || "tenggat ditentukan"}`}</p>{#if follow.review_note}<p class="text-xs muted">{follow.review_note}</p>{/if}
            {:else if skipped}<p class="text-xs muted">Tidak diperlukan</p>
            {:else if stage === "realization" && selected.realizations?.length}<p class="text-sm muted">Realisasi disetujui</p><p class="text-xs muted">{selected.realizations[0].occurred_at}</p>
            {:else}<p class="text-xs muted">Menunggu proses</p>{/if}</div>
        </li>
      {/each}
    </ol>
  </section>
  <section class="card !p-0 overflow-hidden">
    <div class="bg-gradient-to-br from-brand-50 via-brand-100 to-brand-200 text-brand-950 p-6 sm:p-8">
      <div class="flex flex-wrap items-start justify-between gap-3">
        <div><p class="text-xs uppercase tracking-[.18em] font-bold text-brand-800">Detail pengajuan</p><h2 class="font-bold text-2xl sm:text-3xl mt-2">{selected.proposal_name || "Proposal lama"}</h2><p class="text-brand-800 mt-2">{selected.entity_name}</p></div>
        <span class="rounded-full px-3 py-1 text-sm font-semibold bg-white/90 text-brand-950">{statusLabels[selected.status] || selected.status}</span>
      </div>
    </div>
    <div class="p-5 sm:p-6 space-y-5">
    <div class="grid grid-cols-2 sm:grid-cols-3 gap-3 text-sm"><div class="rounded-xl bg-brand-50 p-4"><p class="muted">Revisi</p><p class="font-bold text-lg">{selected.revision_no}</p></div><div class="rounded-xl bg-brand-50 p-4"><p class="muted">Tanggal masuk</p><p class="font-semibold">{selected.proposal_received_at || "Belum diisi"}</p></div><div class="rounded-xl bg-brand-50 p-4"><p class="muted">Realisasi</p><p class="font-semibold">{selected.realized_amount_idr == null ? "Belum ada" : money(selected.realized_amount_idr)}</p></div></div>
    <div class="border-t border-brand-100 pt-4">
      <h3 class="font-semibold mb-2">Berkas</h3>
      <div class="space-y-2">{#each selected.attachments || [] as attachment}<div class="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-brand-100 bg-brand-50 px-3 py-2"><span class="text-sm font-medium">{attachment.purpose.startsWith("follow_up_") ? `Bukti follow up tahap ${attachment.purpose.slice(-1)}` : attachment.purpose} · revisi {attachment.revision_no}</span><button type="button" class="btn btn-secondary tap text-sm" onclick={() => preview(attachment.id, `${attachment.purpose} · revisi ${attachment.revision_no}`)}>Lihat berkas</button></div>{/each}</div>{#if !(selected.attachments || []).length}<p class="muted text-sm mb-3">Belum ada berkas.</p>{/if}{#if ["draft", "revision_requested"].includes(selected.status)}<FilePicker label="Unggah foto bukti, maksimal 5 MB setelah kompresi" onchange={upload} disabled={busy} />{/if}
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
    </div>
  </section>
  <div class="grid gap-5 md:grid-cols-2">
  <section class="card">
    <h3 class="font-bold text-lg mb-4">Follow up</h3>
    {#each selected.followUps || [] as follow}<div class="rounded-lg bg-brand-50 p-3 mb-2"><p class="text-sm font-semibold">Tahap {follow.stage} · {follow.occurred_at}</p><p class="text-sm muted">{follow.note}</p><p class="text-xs muted mt-1">Tenggat: {follow.due_on || "—"} · {follow.status === "approved" ? "Bukti diterima" : follow.status === "rejected" ? "Bukti ditolak" : "Menunggu bukti"}</p>{#if follow.review_note}<p class="text-xs muted">Catatan admin: {follow.review_note}</p>{/if}{#if !isAdmin && follow.status === "pending" && selected.status !== "rejected"}<div class="mt-3"><FilePicker label={`Unggah bukti follow up tahap ${follow.stage}`} onchange={(event) => upload(event, `follow_up_${follow.stage}`)} disabled={busy} /></div>{/if}</div>{:else}<p class="text-sm muted">Belum ada follow up.</p>{/each}
  </section>
  <section class="card">
    <h3 class="font-bold text-lg mb-4">Realisasi</h3>
    {#each selected.realizations || [] as realization}<p
        class="text-sm py-1"
      >
        {realization.occurred_at} · {money(realization.amount_idr)}
      </p>{:else}<p class="text-sm muted">Belum ada realisasi.</p>{/each}
  </section>
  </div>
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
      >{#if selected.followUps?.at(-1)?.status !== "approved"}<p class="rounded-lg bg-amber-50 border border-amber-200 p-3 text-sm text-status-pending">Terima bukti Follow up terakhir sebelum menyetujui pengajuan.</p>{/if}<button
        class="btn tap"
        disabled={busy || (decision === "approved" && selected.followUps?.at(-1)?.status !== "approved")}
        onclick={() => action("/decision", { decision, reason })}
        >Simpan keputusan</button
      >
    </section>{/if}
  {#if selected.status === "approved"}<section class="card space-y-3">
    <h3 class="font-bold">Realisasi pengajuan</h3>
    {#if selected.realizationRequest}<p class="text-sm">Jenis: {selected.realizationRequest.kind === "money" ? "Uang" : selected.realizationRequest.kind === "service" ? "Jasa" : "Barang"} · Status: {selected.realizationRequest.status === "pending" ? "Menunggu persetujuan" : selected.realizationRequest.status === "approved" ? "Disetujui" : "Ditolak"}</p>
      {#if selected.realizationRequest.description}<p>{selected.realizationRequest.description}</p>{/if}
      {#if selected.realizationRequest.review_note}<p class="text-sm muted">Catatan admin: {selected.realizationRequest.review_note}</p>{/if}
    {/if}
    {#if !isAdmin && (!selected.realizationRequest || selected.realizationRequest.status === "rejected")}
      <FilePicker label="Bukti realisasi" onchange={(e) => upload(e, "realisasi")} disabled={busy} />
      <form class="space-y-3" onsubmit={(e) => { e.preventDefault(); action("/realization-request", { kind: realizationKind, description: realizationDescription, amount_idr: realizationKind === "money" ? Number(amount) : null, occurred_at: realizationDate }); }}>
        <label class="field">Bentuk realisasi<select bind:value={realizationKind}><option value="money">Uang</option><option value="service">Jasa</option><option value="goods">Barang</option></select></label>
        <label class="field">Deskripsi<textarea bind:value={realizationDescription} required={realizationKind !== "money"}></textarea></label>
        {#if realizationKind === "money"}<label class="field">Nominal Rp<input type="number" min="1" step="1" bind:value={amount} required /></label>{/if}
        <label class="field">Tanggal realisasi<input type="date" bind:value={realizationDate} required /></label>
        <button class="btn tap" disabled={busy}>Ajukan realisasi</button>
      </form>
    {/if}
    {#if isAdmin && selected.realizationRequest?.status === "pending"}
      <label class="field">Catatan penolakan<textarea bind:value={reviewNote}></textarea></label>
      <div class="flex gap-2"><button class="btn tap" disabled={busy} onclick={() => action("/realization-decision", { decision: "approved", note: reviewNote })}>Setujui realisasi</button><button class="btn btn-secondary tap" disabled={busy} onclick={() => action("/realization-decision", { decision: "rejected", note: reviewNote })}>Tolak realisasi</button></div>
    {/if}
  </section>{/if}
  {#if isAdmin && ["submitted", "revision_requested"].includes(selected.status)}<section class="grid md:grid-cols-2 gap-4">
      {#if !selected.followUps?.length}
      <form
        class="card space-y-3"
        onsubmit={(e) => {
          e.preventDefault();
          action("/follow-ups", {
            occurred_at: followDate,
            note: followNote,
            due_on: followDue,
          });
        }}
      >
        <h3 class="font-bold">Mulai Follow up 1</h3>
        <label class="field"
          >Tanggal<input
            type="date"
            bind:value={followDate}
            required
          /></label
        ><label class="field"
          >Catatan<textarea bind:value={followNote} required
          ></textarea></label><label class="field">Batas unggah bukti<input type="date" bind:value={followDue} required /></label
        ><button class="btn tap" disabled={busy}>Simpan</button>
      </form>
      {:else if selected.followUps.at(-1)?.status === "pending"}
        {@const currentFollow = selected.followUps.at(-1)!}
        <div class="card space-y-3">
          <h3 class="font-bold">Tinjau Follow up {currentFollow.stage}</h3>
          <p class="text-sm muted">Batas bukti: {currentFollow.due_on || "Belum ditentukan"}</p>
          <p class="text-sm">{(selected.attachments || []).filter((attachment) => attachment.purpose === `follow_up_${currentFollow.stage}`).length} bukti diunggah</p>
          <label class="field">Ubah batas unggah<input type="date" bind:value={extendDue} min={new Date().toISOString().slice(0, 10)} /></label>
          <button type="button" class="btn btn-secondary tap" disabled={busy || !extendDue} onclick={() => action(`/follow-ups/${currentFollow.stage}`, { due_on: extendDue }, "PATCH")}>Simpan batas baru</button>
          <label class="field">Catatan penilaian<textarea bind:value={reviewNote}></textarea></label>
          {#if currentFollow.stage < 3}<label class="field">Batas Follow up {currentFollow.stage + 1} bila ditolak<input type="date" bind:value={nextDue} /></label>{/if}
          <div class="flex flex-wrap gap-2"><button type="button" class="btn tap" disabled={busy} onclick={() => action(`/follow-ups/${currentFollow.stage}/review`, { decision: "approved", note: reviewNote })}>Terima bukti</button><button type="button" class="btn btn-secondary tap" disabled={busy || !reviewNote || (currentFollow.stage < 3 && !nextDue)} onclick={() => action(`/follow-ups/${currentFollow.stage}/review`, { decision: "rejected", note: reviewNote, next_due_on: nextDue })}>Tolak bukti</button></div>
        </div>
      {/if}
    </section>{/if}
  </div>
  <dialog bind:this={previewDialog} class="form-dialog !w-[min(54rem,calc(100vw-2rem))]" aria-labelledby="preview-title">
    <div class="flex items-start justify-between gap-3 mb-4"><div><p class="text-xs font-bold uppercase tracking-wide text-brand-700">Pratinjau lampiran</p><h2 id="preview-title" class="font-bold text-lg">{previewLabel}</h2></div><button type="button" class="btn btn-secondary tap" onclick={() => previewDialog.close()}>Tutup</button></div>
    {#if previewId}<img src={`/api/attachments/${previewId}`} alt={`Pratinjau ${previewLabel}`} class="w-full max-h-[70dvh] rounded-lg bg-brand-50 object-contain" />{/if}
    <a href={`/api/attachments/${previewId}`} target="_blank" rel="noreferrer" class="table-action inline-block mt-4">Buka di tab baru</a>
  </dialog>
{:else}
  <section class="space-y-4">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <h2 class="font-bold text-lg">Daftar pengajuan</h2>
      <button class="btn tap" onclick={() => createDialog.showModal()}>Pengajuan baru</button>
    </div>
    <div class="card space-y-3">
      <h3 class="font-semibold">Cari dan filter</h3>
      <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <label class="field">Nama entitas<input type="search" placeholder="Cari nama" bind:value={searchName} oninput={() => page = 1} /></label>
        <label class="field">Status<select bind:value={statusFilter} onchange={() => page = 1}>
          <option value="">Semua status</option>
          {#each Object.entries(statusLabels) as [value, label]}<option {value}>{label}</option>{/each}
        </select></label>
        <label class="field">Realisasi minimum (Rp)<input type="number" min="0" step="1" bind:value={minAmount} oninput={() => page = 1} /></label>
        <label class="field">Realisasi maksimum (Rp)<input type="number" min="0" step="1" bind:value={maxAmount} oninput={() => page = 1} /></label>
        <label class="field">Tanggal proposal dari<input type="date" bind:value={fromDate} onchange={() => page = 1} /></label>
        <label class="field">Tanggal proposal sampai<input type="date" bind:value={toDate} onchange={() => page = 1} /></label>
      </div>
      <button class="btn btn-secondary tap" onclick={clearFilters}>Reset filter</button>
    </div>
    <p class="text-sm muted" role="status">{filteredApplications.length} pengajuan ditemukan</p>
    <div class="table-scroll card">
      <table class="data-table">
        <thead><tr>
          <th scope="col">Nama entitas</th>
          <th scope="col">Proposal</th>
          <th scope="col">Status</th>
          <th scope="col">Revisi</th>
          <th scope="col">Tanggal proposal</th>
          <th scope="col">Realisasi</th>
          <th scope="col">Aksi</th>
        </tr></thead>
        <tbody>
          {#each visibleApplications as proposal}
            <tr>
              <td class="font-semibold">{proposal.entity_name}</td>
              <td>{proposal.proposal_name || "Proposal lama"}</td>
              <td>{statusLabels[proposal.status] || proposal.status}</td>
              <td>{proposal.revision_no}</td>
              <td>{proposal.proposal_received_at || "—"}</td>
              <td>{proposal.realized_amount_idr == null ? "Belum ada" : money(proposal.realized_amount_idr)}</td>
              <td><button class="table-action tap" onclick={() => open(proposal.id)} aria-label="Lihat pengajuan {proposal.entity_name}">Lihat</button></td>
            </tr>
          {:else}
            <tr><td colspan="7" class="muted">Tidak ada pengajuan sesuai filter.</td></tr>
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
  <dialog bind:this={createDialog} class="form-dialog" aria-labelledby="proposal-dialog-title">
    <div class="flex items-start justify-between gap-3 mb-5">
      <h2 id="proposal-dialog-title" class="font-bold text-xl">Pengajuan baru</h2>
      <button type="button" class="btn btn-secondary tap" aria-label="Tutup" onclick={() => createDialog.close()}>Tutup</button>
    </div>
    {#if error}<div class="toast toast-error dialog-toast" role="alert">{error}</div>{/if}
    <form class="space-y-4" onsubmit={(event) => { event.preventDefault(); createApplication(); }}>
      <label class="field">Proposal<select bind:value={proposalId} required>
        <option value="">Pilih proposal aktif</option>
        {#each proposals.filter((proposal) => proposal.effective_status === "active") as proposal}<option value={proposal.id}>{proposal.name}</option>{/each}
      </select></label>
      {#if !proposals.some((proposal) => proposal.effective_status === "active")}<p class="muted text-sm">Belum ada proposal aktif. Admin utama perlu membuka proposal terlebih dahulu.</p>{/if}
      {#if isAdmin}<label class="field">Entitas<select bind:value={proposalEntity} required>
        <option value="">Pilih entitas</option>
        {#each entities as entity}<option value={entity.id}>{entity.name}</option>{/each}
      </select></label>{:else}<p class="text-sm"><strong>Instansi:</strong> {organizationName}</p>{/if}
      <label class="field">Tanggal proposal masuk<input type="date" bind:value={proposalDate} /></label>
      <div class="flex justify-end gap-2 pt-3 border-t border-brand-100">
        <button type="button" class="btn btn-secondary tap" onclick={() => createDialog.close()}>Batal</button>
        <button type="submit" class="btn tap" disabled={busy || !proposals.some((proposal) => proposal.effective_status === "active")}>Buat draf</button>
      </div>
    </form>
  </dialog>
{/if}
