<script lang="ts">
  import { onMount } from "svelte";
  import { money, dateTime, dateOnly, receivedAt } from "../lib/format";
  import type { Application, Entity, Proposal, User } from "../lib/types";
  import FilePicker from "./FilePicker.svelte";
  import DateInput from "./DateInput.svelte";
  import SearchSelect from "./SearchSelect.svelte";

  export let selected: Application | null;
  export let applications: Application[];
  export let entities: Entity[];
  export let proposals: Proposal[];
  export let users: User[];
  export let isAdmin: boolean;
  export let busy: boolean;
  export let error: string;
  export let proposalEntity: string;
  export let proposalId: string;
  export let proposalDate: string;
  export let proposalOwner: string;
  export let openCreate: boolean;
  export let opened: () => void;
  export let followDate: string;
  export let followNote: string;
  export let amount: string;
  export let realizationDate: string;
  export let close: () => void;
  export let open: (id: string) => Promise<void>;
  export let createApplication: () => Promise<void>;
  export let upload: (event: Event, kind?: string) => Promise<void>;
  export let deleteAttachment: (id: string) => Promise<void>;
  export let deleteApplication: (id: string) => Promise<boolean>;
  export let fetchApplication: (id: string) => Promise<Application>;
  export let action: (path: string, data?: unknown, method?: string) => Promise<void>;
  let createDialog: HTMLDialogElement;
  let deleteDialog: HTMLDialogElement;
  let deleteTarget: Application | null = null;
  function showDelete(application: Application) {
    deleteTarget = application;
    deleteDialog.showModal();
  }
  let entityDialog: HTMLDialogElement;
  let detailEntity: Entity | null = null;
  function showEntity(id: string) {
    detailEntity = entities.find((entity) => entity.id === id) || null;
    if (detailEntity) entityDialog.showModal();
  }
  let createStep = 1;
  function showCreate() {
    createStep = 1;
    createDialog.showModal();
  }
  let receivedDate = "";
  $: if (selected) receivedDate = selected.proposal_received_at?.slice(0, 10) || "";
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
  let exporting = false;
  let exportError = "";
  let realizationKind: "money" | "service" | "goods" = "money";
  let realizationDescription = "";
  let reviewNote = "";
  let reviewMode: "" | "approved" | "rejected" = "";
  let reviewFor = "";
  let followDue = "";
  let followMode: "single" | "range" = "single";
  let nextDue = "";
  let extendDue = "";
  let editFollowStart = "";
  let editRealizedDate = "";
  const pageSize = 10;
  const statusLabels: Record<string, string> = {
    draft: "Draf",
    submitted: "Diajukan",
    revision_requested: "Perlu revisi",
    approved: "Disetujui",
    rejected: "Ditolak",
  };
  function currentStatus(proposal: Application) {
    if (proposal.status !== "submitted" && proposal.status !== "approved") return statusLabels[proposal.status] || proposal.status;
    if (proposal.status === "approved") {
      if (proposal.realized_amount_idr != null || proposal.realizations?.length) return "Realisasi";
      const requestStatus = proposal.realization_request_status || proposal.realizationRequest?.status;
      if (requestStatus === "pending") return "Realisasi menunggu persetujuan";
      if (requestStatus === "rejected") return "Realisasi ditolak";
      return "Menunggu realisasi";
    }
    const follow = proposal.followUps?.at(-1);
    const stage = proposal.current_follow_stage || follow?.stage;
    const followStatus = proposal.current_follow_status || follow?.status;
    if (!stage) return "Menunggu follow up 1";
    if (followStatus === "pending") return `Follow up ${stage} · menunggu penilaian`;
    if (followStatus === "rejected") return `Follow up ${stage} · bukti ditolak`;
    return `Follow up ${stage} · bukti diterima`;
  }
  function statusBadgeClass(proposal: Application) {
    const status = currentStatus(proposal);
    if (status === "Ditolak" || status === "Realisasi ditolak" || status.includes("bukti ditolak")) return "border-red-200 bg-red-50 text-status-error";
    if (status === "Realisasi" || status.includes("bukti diterima")) return "border-green-200 bg-green-50 text-status-success";
    if (status === "Draf") return "border-slate-200 bg-slate-100 text-slate-700";
    if (status === "Perlu revisi") return "border-amber-200 bg-amber-50 text-status-pending";
    return "border-brand-200 bg-brand-50 text-brand-700";
  }
  function statusBadgeText(proposal: Application) {
    const status = currentStatus(proposal);
    const follow = /follow up ([1-3])/i.exec(status);
    return follow ? `Follow up ${follow[1]}` : status;
  }
  const statusOptions = [
    statusLabels.draft, statusLabels.revision_requested, statusLabels.rejected,
    "Menunggu follow up 1",
    ...[1, 2, 3].flatMap((stage) => [
      `Follow up ${stage} · menunggu penilaian`,
      `Follow up ${stage} · bukti ditolak`,
      `Follow up ${stage} · bukti diterima`,
    ]),
    "Menunggu realisasi", "Realisasi menunggu persetujuan", "Realisasi ditolak", "Realisasi",
  ];
  $: filteredApplications = applications.filter((proposal) => {
    if (searchName && !proposal.entity_name.toLocaleLowerCase("id").includes(searchName.trim().toLocaleLowerCase("id"))) return false;
    if (statusFilter && currentStatus(proposal) !== statusFilter) return false;
    const amount = proposal.realized_amount_idr;
    if (minAmount !== "" && (amount == null || amount < Number(minAmount))) return false;
    if (maxAmount !== "" && (amount == null || amount > Number(maxAmount))) return false;
    const date = proposal.proposal_received_at?.slice(0, 10);
    if (fromDate && (!date || date < fromDate)) return false;
    if (toDate && (!date || date > toDate)) return false;
    return true;
  });
  $: pageCount = Math.max(1, Math.ceil(filteredApplications.length / pageSize));
  $: if (page > pageCount) page = pageCount;
  $: visibleApplications = filteredApplications.slice((page - 1) * pageSize, page * pageSize);
  $: availableProposals = proposals.filter((proposal) => proposal.effective_status === "active").sort((a, b) => b.created_at.localeCompare(a.created_at));
  $: availableUsers = users.filter((user) => user.role === "user" && user.active !== 0);
  $: {
    const currentFollowId = selected?.followUps?.at(-1)?.id || "";
    if (currentFollowId !== reviewFor) {
      reviewFor = currentFollowId;
      reviewMode = "";
      reviewNote = "";
      nextDue = "";
      extendDue = "";
      editFollowStart = "";
    }
  }
  function clearFilters() {
    searchName = statusFilter = minAmount = maxAmount = fromDate = toDate = "";
    page = 1;
  }
  async function exportXlsx() {
    exporting = true;
    exportError = "";
    try {
      const { default: writeXlsxFile } = await import("write-excel-file/browser");
      const rows = [
        ["Nama instansi", "Proposal", "Pengaju", "Status", "Revisi", "Tanggal proposal", "Realisasi (Rp)"],
        ...filteredApplications.map((proposal) => [
          proposal.entity_name,
          proposal.proposal_name || "Proposal lama",
          proposal.owner_name || "",
          currentStatus(proposal),
          proposal.revision_no,
          proposal.proposal_received_at ? receivedAt(proposal.proposal_received_at) : "",
          proposal.realized_amount_idr,
        ]),
      ];
      const details: Application[] = [];
      for (let index = 0; index < filteredApplications.length; index += 5) {
        details.push(...await Promise.all(filteredApplications.slice(index, index + 5).map((item) => fetchApplication(item.id))));
      }
      const detailRows = [
        ["Nama instansi", "Proposal", "Pengaju", "Status terkini", "Tanggal dibuat", "Tanggal proposal", "Revisi", "Jumlah bukti", "Tanggal diajukan", "Keputusan", "Tanggal keputusan", "Catatan keputusan", ...[1, 2, 3].flatMap((stage) => [`Follow up ${stage} mulai`, `Follow up ${stage} batas`, `Follow up ${stage} status`, `Follow up ${stage} catatan`, `Follow up ${stage} hasil penilaian`]), "Jenis realisasi", "Uraian realisasi", "Tanggal permintaan realisasi", "Nilai diminta (Rp)", "Status permintaan realisasi", "Catatan penilaian realisasi", "Tanggal realisasi", "Nilai terealisasi (Rp)"],
        ...details.map((item) => {
          const submitted = item.events?.find((event) => event.kind === "submitted");
          const decision = item.events?.filter((event) => ["approved", "rejected", "revision_requested"].includes(event.kind)).at(-1);
          return [
            item.entity_name, item.proposal_name || "Proposal lama", item.owner_name || "", currentStatus(item),
            item.created_at ? dateTime(item.created_at) : "", item.proposal_received_at ? receivedAt(item.proposal_received_at) : "",
            item.revision_no, item.attachments?.length || 0, submitted ? dateTime(submitted.created_at) : "",
            decision?.kind === "approved" ? "Disetujui" : decision?.kind === "rejected" ? "Ditolak" : decision?.kind === "revision_requested" ? "Perlu revisi" : "",
            decision ? dateTime(decision.created_at) : "", decision?.note || "",
            ...[1, 2, 3].flatMap((stage) => {
              const follow = item.followUps?.find((entry) => entry.stage === stage);
              return [follow?.occurred_at ? dateOnly(follow.occurred_at) : "", follow?.due_on ? dateOnly(follow.due_on) : "", follow?.status || "", follow?.note || "", follow?.review_note || ""];
            }),
            item.realizationRequest?.kind === "money" ? "Uang" : item.realizationRequest?.kind === "service" ? "Jasa" : item.realizationRequest?.kind === "goods" ? "Barang" : "",
            item.realizationRequest?.description || "", item.realizationRequest?.occurred_at ? dateOnly(item.realizationRequest.occurred_at) : "",
            item.realizationRequest?.amount_idr ?? "", item.realizationRequest?.status || "", item.realizationRequest?.review_note || "",
            item.realizations?.[0]?.occurred_at ? dateOnly(item.realizations[0].occurred_at) : "", item.realized_amount_idr ?? "",
          ];
        }),
      ];
      await writeXlsxFile([
        { data: rows, sheet: "Ringkasan", columns: [{ width: 32 }, { width: 32 }, { width: 28 }, { width: 36 }, { width: 10 }, { width: 22 }, { width: 20 }] },
        { data: detailRows, sheet: "Detail Pengajuan", columns: detailRows[0].map((heading) => ({ width: heading.includes("catatan") || heading.includes("Uraian") ? 42 : 24 })) },
      ]).toFile("daftar-pengajuan.xlsx");
    } catch {
      exportError = "Gagal mengekspor pengajuan. Coba lagi.";
    } finally {
      exporting = false;
    }
  }
  onMount(() => {
    if (openCreate && !selected) {
      showCreate();
      opened();
    }
  });
</script>

{#if selected}<div class="flex w-full min-w-0 items-center justify-between gap-2 px-4 sm:gap-3 md:px-0">
    <button class="btn-secondary btn tap" onclick={close}>← <span class="sm:hidden">Kembali</span><span class="hidden sm:inline">Kembali ke daftar</span></button>
    {#if isAdmin}<button type="button" class="btn btn-danger tap" disabled={busy} onclick={() => showDelete(selected)}><span class="sm:hidden">Hapus</span><span class="hidden sm:inline">Hapus pengajuan</span></button>{/if}
  </div>
  <div class="w-full min-w-0 max-w-full space-y-5 break-words">
  <section class="card">
    <p class="text-xs uppercase tracking-[.16em] font-bold text-brand-700 mb-1">Timeline</p>
    <h3 class="font-bold text-lg mb-5">Progres pengajuan</h3>
    <div class="min-w-0 pb-2">
    <ol class="grid gap-3 sm:grid-cols-7 sm:gap-0" aria-label="Progres pengajuan">
      {#each ["draft", "submitted", "follow_up_1", "follow_up_2", "follow_up_3", "decision", "realization"] as stage, index}
        {@const event = stage === "submitted" ? selected.events?.find((item) => item.kind === "submitted") : stage === "decision" ? selected.events?.filter((item) => ["approved", "rejected", "revision_requested"].includes(item.kind)).slice(-1)[0] : null}
        {@const follow = stage.startsWith("follow_up_") ? selected.followUps?.find((item) => item.stage === Number(stage.slice(-1))) : null}
        {@const finished = ["approved", "rejected"].includes(selected.status)}
        {@const skipped = stage.startsWith("follow_up_") && !follow && finished}
        {@const reached = index === 0 || !!event || !!follow || !!skipped || (stage === "realization" && !!selected.realizations?.length)}
        {@const nextStageReached = index === 0 ? !!selected.events?.some((item) => item.kind === "submitted") : index < 4 ? !!selected.followUps?.find((item) => item.stage === index) || finished : index === 4 ? !!selected.events?.some((item) => ["approved", "rejected"].includes(item.kind)) : !!selected.realizations?.length}
        {@const progressColor = selected.status === "rejected" ? "red" : selected.status === "approved" ? "green" : "brand"}
        {@const badge = stage === "draft" ? "Selesai" : stage === "submitted" ? event ? "Terkirim" : "Menunggu" : follow ? follow.status === "approved" ? "Diterima" : follow.status === "rejected" ? "Ditolak" : "Menunggu" : skipped ? "Dilewati" : stage === "decision" ? event ? event.kind === "approved" ? "Disetujui" : event.kind === "rejected" ? "Ditolak" : "Perlu revisi" : "Menunggu" : stage === "realization" && selected.realizations?.length ? "Selesai" : "Menunggu"}
        {@const badgeColor = ["Selesai", "Terkirim", "Diterima", "Disetujui"].includes(badge) ? "bg-green-50 text-status-success" : ["Ditolak", "Perlu revisi"].includes(badge) ? "bg-red-50 text-status-error" : badge === "Dilewati" ? "bg-slate-100 text-slate-600" : "bg-brand-50 text-brand-700"}
        <li class="relative flex min-w-0 items-start gap-3 sm:block sm:pr-3">
          {#if index < 6}<span class="absolute left-3 top-7 bottom-[-.75rem] w-0.5 sm:left-8 sm:right-0 sm:top-[.95rem] sm:bottom-auto sm:h-0.5 sm:w-auto {nextStageReached ? progressColor === 'red' ? 'bg-status-error' : progressColor === 'green' ? 'bg-status-success' : 'bg-brand-600' : 'bg-slate-200'}" aria-hidden="true"></span>{/if}
          <span class="relative z-10 grid size-7 shrink-0 sm:size-8 place-items-center rounded-full border-2 text-xs sm:text-base font-bold {reached ? progressColor === 'red' ? 'border-status-error bg-status-error text-white' : progressColor === 'green' ? 'border-status-success bg-status-success text-white' : 'border-brand-700 bg-brand-700 text-white' : 'border-slate-300 bg-white text-slate-400'}" aria-hidden="true">{skipped ? "–" : reached ? "✓" : index + 1}</span>
          <div class="min-w-0 break-words sm:pt-3"><p class="font-semibold text-sm leading-tight {reached ? 'text-brand-950' : 'text-slate-400'}">{stage === "draft" ? "Draf dibuat" : stage === "submitted" ? "Pengajuan dikirim" : stage.startsWith("follow_up_") ? `Follow up ${stage.slice(-1)}` : stage === "decision" ? "Keputusan" : "Realisasi"}</p><span class="mt-1 inline-block rounded-md px-1.5 py-0.5 text-[11px] font-semibold {badgeColor}">{badge}</span>
            <div class="hidden sm:block">{#if stage === "draft"}<p class="text-xs muted">{selected.created_at ? dateTime(selected.created_at) : "Dibuat"}</p>
            {:else if event}<p class="text-sm muted">{event.kind === "approved" ? "Disetujui" : event.kind === "rejected" ? "Ditolak" : event.kind === "revision_requested" ? "Perlu revisi" : event.note}</p><time class="text-xs muted">{dateTime(event.created_at)}</time>
            {:else if follow}<p class="text-xs muted">{dateOnly(follow.occurred_at)}{#if follow.due_on && follow.due_on !== follow.occurred_at} s.d. {dateOnly(follow.due_on)}{/if}</p><p class="text-xs muted">{follow.note}</p>{#if follow.review_note}<p class="text-xs muted">Catatan admin: {follow.review_note}</p>{/if}
            {:else if skipped}<p class="text-xs muted">Tidak diperlukan</p>
            {:else if stage === "realization" && selected.realizations?.length}<p class="text-xs muted">{dateOnly(selected.realizations[0].occurred_at)}</p>
            {:else}<p class="text-xs muted">Menunggu proses</p>{/if}</div></div>
        </li>
      {/each}
    </ol>
    </div>
  </section>
  <section class="card !p-0 overflow-hidden">
    <div class="bg-gradient-to-br from-brand-50 via-brand-100 to-brand-200 text-brand-950 p-6 sm:p-8">
      <div class="flex flex-wrap items-start justify-between gap-3">
        <div class="min-w-0 break-words"><p class="text-xs uppercase tracking-[.18em] font-bold text-brand-800">Detail pengajuan</p><h2 class="font-bold text-2xl sm:text-3xl mt-2">{selected.proposal_name || "Proposal lama"}</h2><div class="mt-2 text-brand-800"><p>Nama instansi: {#if entities.some((entity) => entity.id === selected.entity_id)}<button type="button" class="underline underline-offset-2" onclick={() => showEntity(selected.entity_id)}>{selected.entity_name}</button>{:else}{selected.entity_name}{/if}</p><p>Pengaju Proposal: {selected.owner_name || "—"}</p></div></div>
        <span class="rounded-full px-3 py-1 text-sm font-semibold bg-white/90 text-brand-950">{currentStatus(selected)}</span>
      </div>
    </div>
    <div class="p-5 sm:p-6 space-y-5">
    <div class="grid min-w-0 grid-cols-1 sm:grid-cols-3 gap-3 text-sm"><div class="min-w-0 rounded-xl bg-brand-50 p-4"><p class="muted">Revisi</p><p class="font-bold text-lg">{selected.revision_no}</p></div><div class="min-w-0 rounded-xl bg-brand-50 p-4"><p class="muted">Tanggal masuk</p><p class="font-semibold break-words">{selected.proposal_received_at ? receivedAt(selected.proposal_received_at) : "Belum diisi"}</p></div><div class="min-w-0 rounded-xl bg-brand-50 p-4"><p class="muted">Realisasi</p><p class="font-semibold break-words">{selected.realizations?.length ? money(selected.realizations.reduce((total, item) => total + item.amount_idr, 0)) : "Belum ada"}</p></div></div>
    {#if isAdmin && selected.status === "draft"}<div class="border-t border-brand-100 pt-4 flex flex-wrap items-end gap-3">
      <label class="field">Revisi tanggal penerimaan<input type="date" lang="id-ID" bind:value={receivedDate} /></label>
      <button type="button" class="btn btn-secondary tap" disabled={busy || receivedDate === selected.proposal_received_at?.slice(0, 10)} onclick={() => action("", { proposal_received_at: receivedDate }, "PATCH")}>Simpan tanggal</button>
    </div>{/if}
    <div class="border-t border-brand-100 pt-4">
      <h3 class="font-semibold mb-2">Berkas proposal dan follow up</h3>
      <div class="space-y-2">{#each (selected.attachments || []).filter((attachment) => attachment.purpose !== "realisasi") as attachment}<div class="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-brand-100 bg-brand-50 px-3 py-2"><span class="text-sm font-medium">{attachment.purpose.startsWith("follow_up_") ? `Bukti follow up tahap ${attachment.purpose.slice(-1)}` : attachment.purpose} · revisi {attachment.revision_no}</span><button type="button" class="btn btn-secondary tap text-sm" onclick={() => preview(attachment.id, `${attachment.purpose} · revisi ${attachment.revision_no}`)}>Lihat berkas</button></div>{:else}<p class="muted text-sm mb-3">Belum ada berkas.</p>{/each}</div>{#if isAdmin && ["draft", "revision_requested"].includes(selected.status)}<FilePicker label="Unggah foto bukti, maksimal 5 MB setelah kompresi" onchange={upload} disabled={busy} />{/if}
    </div>
    {#if isAdmin}<div class="flex flex-wrap items-center justify-between gap-3">
    {#if selected.status === "draft"}<button
        class="btn tap"
        disabled={busy}
        onclick={() => action("/submit")}>Upload Bukti</button
      >{:else if selected.status === "revision_requested"}<button
        class="btn tap"
        disabled={busy}
        onclick={() => action("/resubmit")}>Kirim revisi</button
      >{/if}
    </div>{/if}
    </div>
  </section>
  {#if isAdmin && selected.status === "submitted" && selected.followUps?.at(-1)?.status === "approved"}<section class="card flex flex-wrap items-center justify-between gap-4">
    <div><h3 class="font-bold">Follow up berhasil</h3><p class="text-sm muted mt-1">Setujui pengajuan untuk melanjutkan ke realisasi.</p></div>
    <button class="btn tap" disabled={busy} onclick={() => action("/decision", { decision: "approved", reason: "Follow up diterima" })}>Lanjut ke realisasi</button>
  </section>{/if}
  {#if selected.status === "approved"}<section class="card !p-5 sm:!p-6 space-y-5">
    <div class="flex flex-wrap items-start justify-between gap-3">
      <div><p class="text-xs font-bold uppercase tracking-widest text-brand-700">Realisasi</p><h3 class="mt-1 text-lg font-bold text-brand-950">Detail realisasi</h3></div>
      {#if selected.realizationRequest}<span class="rounded-full px-3 py-1 text-xs font-semibold {selected.realizationRequest.status === 'approved' ? 'bg-green-50 text-status-success' : selected.realizationRequest.status === 'rejected' ? 'bg-red-50 text-status-error' : 'bg-amber-50 text-status-pending'}">{selected.realizationRequest.status === "pending" ? "Menunggu persetujuan" : selected.realizationRequest.status === "approved" ? "Disetujui" : "Ditolak"}</span>{/if}
    </div>
    {#if selected.realizationRequest}<div class="grid gap-4 rounded-xl bg-brand-50 p-4 sm:grid-cols-[10rem_1fr]">
      <div><p class="text-xs muted">Bentuk realisasi</p><p class="mt-1 font-semibold text-brand-950">{selected.realizationRequest.kind === "money" ? "Uang" : selected.realizationRequest.kind === "service" ? "Jasa" : "Barang"}</p></div>
      {#if selected.realizationRequest.description}<div><p class="text-xs muted">Deskripsi</p><p class="mt-1 text-sm text-brand-950">{selected.realizationRequest.description}</p></div>{/if}
      {#if selected.realizationRequest.review_note}<div class="sm:col-span-2 border-t border-brand-200 pt-3"><p class="text-xs muted">Catatan admin</p><p class="mt-1 text-sm text-brand-950">{selected.realizationRequest.review_note}</p></div>{/if}
    </div>{/if}
    {#if isAdmin && selected.realizations?.length}<details class="border-t border-brand-100 pt-4 text-sm">
      <summary class="cursor-pointer font-semibold text-brand-700" onclick={() => editRealizedDate = selected.realizations?.[0]?.occurred_at || ""}>Ubah tanggal realisasi</summary>
      <div class="mt-3 flex flex-wrap items-end gap-3"><label class="field">Tanggal realisasi<DateInput bind:value={editRealizedDate} required /></label><button type="button" class="btn btn-secondary tap" disabled={busy || !editRealizedDate || editRealizedDate === selected.realizations[0].occurred_at} onclick={() => action("/realization-date", { occurred_at: editRealizedDate, previous_date: selected.realizations?.[0]?.occurred_at }, "PATCH")}>Simpan tanggal</button></div>
    </details>{/if}
    {#if (selected.attachments || []).some((attachment) => attachment.purpose === "realisasi")}<div class="border-t border-brand-100 pt-4" aria-label="Foto realisasi tersimpan">
      <h4 class="mb-3 text-sm font-bold text-brand-950">Bukti foto realisasi</h4>
      <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{#each (selected.attachments || []).filter((attachment) => attachment.purpose === "realisasi") as proof, index}<div class="overflow-hidden rounded-xl border border-brand-200 bg-brand-50">
        <button type="button" class="block w-full text-left" onclick={() => preview(proof.id, `Bukti realisasi, foto ${index + 1}`)} aria-label={`Lihat foto ${index + 1} realisasi`}><img src={`/api/attachments/${proof.id}`} alt="" loading="lazy" class="h-32 w-full object-contain" /><span class="block px-3 py-2 text-sm font-semibold text-brand-700">Foto {index + 1} · Lihat</span></button>
        {#if isAdmin && !selected.realizations?.length && (!selected.realizationRequest || selected.realizationRequest.status === "rejected")}<button type="button" class="table-action table-action-danger tap px-3 pb-2" disabled={busy} onclick={() => deleteAttachment(proof.id)} aria-label={`Hapus foto ${index + 1} realisasi`}>Hapus</button>{/if}
      </div>{/each}</div>
    </div>{/if}
    {#if isAdmin && (!selected.realizationRequest || selected.realizationRequest.status === "rejected")}
      <FilePicker label="Bukti realisasi" onchange={(e) => upload(e, "realisasi")} disabled={busy} />
      <form class="space-y-3" onsubmit={(e) => { e.preventDefault(); action("/realization-request", { kind: realizationKind, description: realizationDescription, amount_idr: realizationKind === "money" ? Number(amount) : null, occurred_at: realizationDate }); }}>
        <label class="field">Bentuk realisasi<select bind:value={realizationKind}><option value="money">Uang</option><option value="service">Jasa</option><option value="goods">Barang</option></select></label>
        <label class="field">Deskripsi<textarea bind:value={realizationDescription} required={realizationKind !== "money"}></textarea></label>
        {#if realizationKind === "money"}<label class="field">Nominal Rp<input type="number" min="1" step="1" bind:value={amount} required /></label>{/if}
        <label class="field">Tanggal realisasi<DateInput bind:value={realizationDate} required /></label>
        <button class="btn tap" disabled={busy}>Ajukan realisasi</button>
      </form>
    {/if}
    {#if isAdmin && selected.realizationRequest?.status === "pending"}
      <label class="field">Catatan penolakan<textarea bind:value={reviewNote}></textarea></label>
      <div class="flex gap-2"><button class="btn tap" disabled={busy} onclick={() => action("/realization-decision", { decision: "approved", note: reviewNote })}>Setujui realisasi</button><button class="btn btn-secondary tap" disabled={busy} onclick={() => action("/realization-decision", { decision: "rejected", note: reviewNote })}>Tolak realisasi</button></div>
    {/if}
  </section>{/if}
  {#if isAdmin && ["submitted", "revision_requested"].includes(selected.status)}<section class="space-y-4">
      {#if !selected.followUps?.length}
      <form
        class="card !p-5 sm:!p-6 space-y-5"
        onsubmit={(e) => {
          e.preventDefault();
          action("/follow-ups", {
            occurred_at: followDate,
            note: followNote,
            due_on: followMode === "single" ? followDate : followDue,
          });
        }}
      >
        <div><h3 class="font-bold text-lg">Mulai Follow up 1</h3><p class="text-sm muted mt-1">Tentukan waktu kegiatan. Bukti foto dapat diunggah setelah periode disimpan.</p></div>
        <div class="grid gap-4 sm:grid-cols-2"><label class="field">Periode<select bind:value={followMode}><option value="single">Satu hari</option><option value="range">Rentang tanggal</option></select></label>
        <label class="field"
          >{followMode === "single" ? "Tanggal follow up" : "Tanggal mulai"}<input type="date" lang="id-ID"
            bind:value={followDate}
            required
          /></label
        >{#if followMode === "range"}<label class="field">Tanggal selesai<input type="date" lang="id-ID" min={followDate} bind:value={followDue} required /></label>{/if}</div>
        <label class="field">Catatan kegiatan<textarea bind:value={followNote} rows="3" required></textarea></label>
        <div class="flex justify-end border-t border-brand-100 pt-4"><button class="btn tap" disabled={busy}>Simpan periode follow up</button></div>
      </form>
      {:else if selected.followUps.at(-1)?.status === "pending"}
        {@const currentFollow = selected.followUps.at(-1)!}
        {@const proofs = (selected.attachments || []).filter((attachment) => attachment.purpose === `follow_up_${currentFollow.stage}`)}
        {@const proofCount = proofs.length}
        <div class="card !p-5 sm:!p-6 space-y-5">
          <div class="flex flex-wrap items-start justify-between gap-3">
            <div><h3 class="font-bold text-lg">Follow up {currentFollow.stage}</h3><p class="text-sm muted mt-1">{dateOnly(currentFollow.occurred_at)}{#if currentFollow.due_on && currentFollow.due_on !== currentFollow.occurred_at} s.d. {dateOnly(currentFollow.due_on)}{/if}</p></div>
            <span class="rounded-full bg-amber-50 px-3 py-1 text-xs font-bold text-status-pending">Menunggu penilaian</span>
          </div>
          <div class="grid gap-6 border-t border-brand-100 pt-5 lg:grid-cols-2">
          <div class="space-y-3">
            <div><p class="font-semibold">1. Bukti foto</p><p class="text-sm muted">Unggah foto kegiatan sebelum memilih hasil.</p></div>
            <FilePicker label="Upload bukti follow up" onchange={(event) => upload(event, `follow_up_${currentFollow.stage}`)} disabled={busy} />
            <p class="text-sm {proofCount ? 'text-status-success' : 'text-status-pending'}" role="status">{proofCount ? `${proofCount} foto tersimpan.` : "Belum ada foto. Unggah minimal satu foto."}</p>
            {#if proofCount}<div class="space-y-2" aria-label="Foto follow up tersimpan">
              {#each proofs as proof, index}<div class="flex flex-wrap items-center gap-3 rounded-xl border border-brand-200 bg-brand-50 p-2">
                <img src={`/api/attachments/${proof.id}`} alt="" loading="lazy" class="size-12 rounded-lg object-cover" />
                <span class="mr-auto text-sm font-medium">Foto {index + 1}</span>
                <button type="button" class="table-action tap" onclick={() => preview(proof.id, `Bukti Follow up ${currentFollow.stage}, foto ${index + 1}`)}>Lihat</button>
                <button type="button" class="table-action table-action-danger tap" disabled={busy} onclick={() => deleteAttachment(proof.id)} aria-label={`Hapus foto ${index + 1} Follow up ${currentFollow.stage}`}>Hapus</button>
              </div>{/each}
            </div>{/if}
          </div>
          <div class="space-y-3 lg:border-l lg:border-brand-100 lg:pl-6">
            <div><p class="font-semibold">2. Hasil penilaian</p><p class="text-sm muted">Pilih satu hasil setelah bukti foto diperiksa.</p></div>
            <div class="flex flex-wrap gap-2" role="group" aria-label="Hasil penilaian follow up">
              <button type="button" class="btn tap {reviewMode === 'approved' ? '' : 'btn-secondary'}" aria-pressed={reviewMode === "approved"} disabled={busy || !proofCount} onclick={() => reviewMode = "approved"}>Bukti diterima</button>
              <button type="button" class="btn tap {reviewMode === 'rejected' ? 'btn-danger' : 'btn-secondary'}" aria-pressed={reviewMode === "rejected"} disabled={busy || !proofCount} onclick={() => reviewMode = "rejected"}>Bukti ditolak</button>
            </div>
            {#if reviewMode === "approved"}
              <p class="rounded-lg bg-green-50 p-3 text-sm text-status-success">Bukti diterima. Setelah disimpan, tombol “Lanjut ke realisasi” akan muncul.</p>
              <button type="button" class="btn tap" disabled={busy} onclick={() => action(`/follow-ups/${currentFollow.stage}/review`, { decision: "approved" })}>Simpan: bukti diterima</button>
            {:else if reviewMode === "rejected"}
              <label class="field">Alasan penolakan<textarea bind:value={reviewNote} rows="3" required placeholder="Jelaskan bukti yang perlu diperbaiki"></textarea></label>
              {#if currentFollow.stage < 3}<label class="field">Tanggal Follow up {currentFollow.stage + 1}<input type="date" lang="id-ID" bind:value={nextDue} required /></label>{/if}
              <button type="button" class="btn btn-danger tap" disabled={busy || !reviewNote.trim() || (currentFollow.stage < 3 && !nextDue)} onclick={() => action(`/follow-ups/${currentFollow.stage}/review`, { decision: "rejected", note: reviewNote, next_due_on: nextDue })}>Simpan: bukti ditolak{currentFollow.stage < 3 ? `, lanjut Follow up ${currentFollow.stage + 1}` : ", pengajuan gagal"}</button>
            {/if}
          </div>
          </div>
          <details class="border-t border-brand-100 pt-4 text-sm">
            <summary class="cursor-pointer font-semibold text-brand-700" onclick={() => { editFollowStart = currentFollow.occurred_at; extendDue = currentFollow.due_on || currentFollow.occurred_at; }}>Ubah tanggal follow up {currentFollow.stage}</summary>
            <div class="mt-3 space-y-3"><div class="grid gap-3 sm:grid-cols-2"><label class="field">Tanggal mulai<input type="date" lang="id-ID" bind:value={editFollowStart} required /></label><label class="field">Tanggal selesai<input type="date" lang="id-ID" bind:value={extendDue} min={editFollowStart} required /></label></div><button type="button" class="btn btn-secondary tap" disabled={busy || !editFollowStart || !extendDue || extendDue < editFollowStart || (editFollowStart === currentFollow.occurred_at && extendDue === currentFollow.due_on)} onclick={() => action(`/follow-ups/${currentFollow.stage}`, { occurred_at: editFollowStart, due_on: extendDue }, "PATCH")}>Simpan tanggal</button></div>
          </details>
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
  <section class="card !p-0 overflow-hidden">
    <div class="flex flex-wrap items-center justify-between gap-3 border-b border-brand-100 px-5 py-4 sm:px-6">
      <div><h2 class="font-bold text-lg">Daftar pengajuan</h2><p class="text-sm muted mt-1">Pantau semua proposal yang diajukan.</p></div>
      <div class="flex flex-wrap items-center gap-3"><span class="rounded-lg bg-brand-50 px-3 py-2 text-sm font-bold text-brand-700" role="status">{filteredApplications.length} pengajuan ditemukan</span><button type="button" class="btn btn-secondary tap" disabled={exporting || !filteredApplications.length} onclick={exportXlsx}>{exporting ? "Mengekspor..." : "Export to XLSX"}</button><button class="btn tap" onclick={showCreate}>Pengajuan baru</button></div>
    </div>
    {#if exportError}<p class="px-5 pt-4 text-sm text-status-error sm:px-6" role="alert">{exportError}</p>{/if}
    <div class="space-y-3 px-5 py-5 sm:px-6">
      <h3 class="font-semibold text-sm">Cari dan filter</h3>
      <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <label class="field">Nama instansi<input type="search" placeholder="Cari nama" bind:value={searchName} oninput={() => page = 1} /></label>
        <label class="field">Status<select bind:value={statusFilter} onchange={() => page = 1}>
          <option value="">Semua status</option>
          {#each statusOptions as label}<option value={label}>{label}</option>{/each}
        </select></label>
        <label class="field">Realisasi minimum (Rp)<input type="number" min="0" step="1" bind:value={minAmount} oninput={() => page = 1} /></label>
        <label class="field">Realisasi maksimum (Rp)<input type="number" min="0" step="1" bind:value={maxAmount} oninput={() => page = 1} /></label>
        <label class="field">Tanggal proposal dari<input type="date" lang="en-GB" bind:value={fromDate} onchange={() => page = 1} /></label>
        <label class="field">Tanggal proposal sampai<input type="date" lang="en-GB" bind:value={toDate} onchange={() => page = 1} /></label>
      </div>
      <button class="btn btn-secondary tap" onclick={clearFilters}>Reset filter</button>
    </div>
    <div class="table-scroll border-t border-brand-100 px-5 sm:px-6">
      <table class="data-table">
        <thead><tr>
          <th scope="col">Nama instansi</th>
          <th scope="col">Proposal</th>
          <th scope="col">Pengaju</th>
          <th scope="col">Status</th>
          <th scope="col">Revisi</th>
          <th scope="col">Tanggal proposal</th>
          <th scope="col">Realisasi</th>
          <th scope="col">Aksi</th>
        </tr></thead>
        <tbody>
          {#each visibleApplications as proposal}
            <tr>
              <td class="font-semibold"><button type="button" class="table-action tap text-left" onclick={() => showEntity(proposal.entity_id)} aria-label={`Lihat detail instansi ${proposal.entity_name}`}>{proposal.entity_name}</button></td>
              <td>{proposal.proposal_name || "Proposal lama"}</td>
              <td>{proposal.owner_name || "—"}</td>
              <td><span class="inline-flex max-w-52 rounded-full border px-3 py-1 text-xs font-semibold leading-snug {statusBadgeClass(proposal)}">{statusBadgeText(proposal)}</span></td>
              <td>{proposal.revision_no}</td>
              <td>{proposal.proposal_received_at ? receivedAt(proposal.proposal_received_at) : "—"}</td>
              <td>{proposal.realized_amount_idr == null ? "Belum ada" : money(proposal.realized_amount_idr)}</td>
              <td><button class="table-action tap" onclick={() => open(proposal.id)} aria-label="Lihat pengajuan {proposal.entity_name}">Lihat</button></td>
            </tr>
          {:else}
            <tr><td colspan="8" class="muted">Tidak ada pengajuan sesuai filter.</td></tr>
          {/each}
        </tbody>
      </table>
    </div>
    {#if pageCount > 1}<div class="flex items-center justify-between gap-3 border-t border-brand-100 px-5 py-4 sm:px-6">
      <button class="btn btn-secondary tap" disabled={page === 1} onclick={() => page--}>Sebelumnya</button>
      <span class="text-sm muted">Halaman {page} dari {pageCount}</span>
      <button class="btn btn-secondary tap" disabled={page === pageCount} onclick={() => page++}>Berikutnya</button>
    </div>{/if}
  </section>
  {#if isAdmin}<dialog bind:this={createDialog} class="form-dialog" aria-labelledby="proposal-dialog-title">
    <div class="flex items-start justify-between gap-3 mb-5">
      <h2 id="proposal-dialog-title" class="font-bold text-xl">Pengajuan baru</h2>
      <button type="button" class="btn btn-secondary tap" aria-label="Tutup" onclick={() => createDialog.close()}>Tutup</button>
    </div>
    {#if error}<div class="toast toast-error dialog-toast" role="alert">{error}</div>{/if}
    <form class="space-y-4" onsubmit={(event) => { event.preventDefault(); if (createStep === 3) createApplication(); }}>
      <div class="space-y-2"><p class="text-xs font-bold uppercase tracking-wide text-brand-700">Langkah {createStep} dari 3</p><div class="grid grid-cols-3 gap-2" aria-label={`Progres pengajuan baru, langkah ${createStep} dari 3`}>{#each [1, 2, 3] as step}<span class="h-1.5 rounded-full {step <= createStep ? 'bg-brand-700' : 'bg-brand-100'}"></span>{/each}</div></div>
      {#if createStep === 1}
        <h3 class="font-semibold">Pilih proposal</h3>
        <SearchSelect label="Proposal" placeholder="Cari dan pilih proposal aktif" items={availableProposals} bind:value={proposalId} />
        <p class="text-xs muted">Klik kolom untuk melihat proposal terbaru, lalu pilih satu hasil.</p>
        {#if !availableProposals.length}<p class="muted text-sm">Belum ada proposal aktif. Admin utama perlu membuka proposal terlebih dahulu.</p>{/if}
      {:else if createStep === 2}
        <h3 class="font-semibold">Pilih instansi dan pengaju</h3>
        <SearchSelect label="Instansi" placeholder="Cari dan pilih instansi" items={entities} bind:value={proposalEntity} />
        <SearchSelect label="Nama pengaju" placeholder="Cari dan pilih pengguna" items={availableUsers} bind:value={proposalOwner} />
        {#if !availableUsers.length}<p class="text-sm muted">Belum ada pengguna aktif. Tambahkan pengguna sebelum membuat pengajuan.</p>{/if}
      {:else}
        <h3 class="font-semibold">Tanggal proposal masuk</h3>
        <label class="field">Pilih tanggal<input type="date" lang="id-ID" bind:value={proposalDate} required /></label>
        {#if proposalDate}<p class="text-xs muted">Terpilih: {dateOnly(proposalDate)}</p>{/if}
      {/if}
      <div class="flex items-center justify-between gap-2 pt-3 border-t border-brand-100">
        <button type="button" class="btn btn-secondary tap" onclick={() => createStep > 1 ? createStep-- : createDialog.close()}>← Kembali</button>
        {#if createStep < 3}<button type="button" class="btn tap" disabled={busy || (createStep === 1 ? !proposalId : !proposalEntity || !proposalOwner)} onclick={() => createStep++}>Berikutnya</button>
        {:else}<button type="submit" class="btn tap" disabled={busy || !proposalDate}>Buat draf</button>{/if}
      </div>
    </form>
  </dialog>{/if}
{/if}
<dialog bind:this={entityDialog} class="form-dialog" aria-labelledby="entity-detail-title">
  {#if detailEntity}
    <div class="flex items-start justify-between gap-3 mb-5">
      <h2 id="entity-detail-title" class="font-bold text-xl break-words">{detailEntity.name}</h2>
      <button type="button" class="btn btn-secondary tap" onclick={() => entityDialog.close()}>Tutup</button>
    </div>
    <dl class="space-y-3 text-sm">
      <div><dt class="muted">Jenis</dt><dd class="font-semibold capitalize">{detailEntity.type || "—"}</dd></div>
      <div><dt class="muted">Alamat</dt><dd class="font-semibold break-words">{detailEntity.address || "—"}</dd></div>
      <div><dt class="muted">No. PIC</dt><dd class="font-semibold break-words">{detailEntity.pic_phone || "—"}</dd></div>
      <div><dt class="muted">Tahun target</dt><dd class="font-semibold">{detailEntity.target_year || "—"}</dd></div>
    </dl>
  {/if}
</dialog>
{#if isAdmin}<dialog bind:this={deleteDialog} class="form-dialog" aria-labelledby="delete-application-title">
  <h2 id="delete-application-title" class="font-bold text-xl mb-3">Hapus pengajuan?</h2>
  <p class="muted mb-4">Pengajuan {deleteTarget?.entity_name} untuk proposal {deleteTarget?.proposal_name || "lama"} beserta seluruh riwayat dan bukti foto akan dihapus permanen.</p>
  {#if error}<div class="toast toast-error dialog-toast" role="alert">{error}</div>{/if}
  <div class="flex justify-end gap-2"><button type="button" class="btn btn-secondary tap" onclick={() => deleteDialog.close()}>Batal</button><button type="button" class="btn btn-danger tap" disabled={busy} onclick={async () => { if (deleteTarget && await deleteApplication(deleteTarget.id)) deleteDialog.close(); }}>Hapus pengajuan</button></div>
</dialog>{/if}
