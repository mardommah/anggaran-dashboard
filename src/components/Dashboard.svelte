<script lang="ts">
  import { money } from "../lib/format";
  import type { DashboardData, Proposal } from "../lib/types";

  export let dashboard: DashboardData;
  export let proposals: Proposal[];
  export let proposalId: string;
  export let onProposalChange: (proposalId: string) => Promise<void>;

  const percent = (count: number, total: number) =>
    total ? Math.round((count / total) * 100) : 0;
  $: entityTotal = dashboard.proposals + dashboard.pending;
  $: participation = percent(dashboard.proposals, entityTotal);
  $: topDonors = dashboard.lists.donors.slice(0, 5);
  $: largestDonation = Math.max(0, ...topDonors.map((item) => item.amount_idr));
  $: stages = dashboard.progress;
  $: groups = [
    { title: "Penyumbang", description: "Instansi dengan realisasi", items: dashboard.lists.donors, count: dashboard.donors },
    { title: "Proposal masuk", description: "Instansi yang sudah mengajukan", items: dashboard.lists.proposals, count: dashboard.proposals },
    { title: "Belum masuk", description: "Instansi tanpa pengajuan", items: dashboard.lists.pending, count: dashboard.pending },
    ...dashboard.progress.filter((stage) => stage.count > 0).map((stage) => ({
      title: stage.label,
      description: "Posisi tiap pengajuan",
      items: dashboard.lists.progress[stage.key] || [],
      count: stage.count,
    })),
  ];
</script>

<div class="space-y-6">
  <div class="card flex flex-wrap items-center justify-between gap-3 !p-4">
    <div><h2 class="font-bold text-brand-950">Filter dashboard</h2><p class="text-xs muted">Seluruh angka dan grafik mengikuti proposal pilihan.</p></div>
    <label class="field w-full sm:w-72"><span class="text-sm font-semibold">Nama proposal</span><select value={proposalId} onchange={(event) => onProposalChange(event.currentTarget.value)}><option value="">Semua proposal</option>{#each proposals as proposal}<option value={proposal.id}>{proposal.name}</option>{/each}</select></label>
  </div>
  <section class="relative overflow-hidden rounded-2xl bg-brand-950 px-6 py-7 text-white sm:px-8 sm:py-9">
    <div class="absolute -right-16 -top-24 size-72 rounded-full border-[42px] border-white/5" aria-hidden="true"></div>
    <div class="absolute bottom-0 right-0 h-1 w-36 bg-accent" aria-hidden="true"></div>
    <div class="relative max-w-2xl">
      <p class="text-xs font-bold uppercase tracking-[.2em] text-brand-200">Ringkasan SmartPro</p>
      <h2 class="mt-3 text-2xl font-bold tracking-tight sm:text-3xl">Pantau pengajuan dan realisasi</h2>
      <p class="mt-3 text-sm leading-6 text-brand-200">Lihat capaian anggaran, pengajuan masuk, dan tindak lanjut dalam satu tampilan.</p>
      <div class="mt-7 flex flex-wrap items-end gap-x-8 gap-y-4 border-t border-white/15 pt-5">
        <div><p class="text-xs font-semibold uppercase tracking-widest text-brand-200">Total realisasi</p><p class="mt-1 text-2xl font-bold tabular-nums sm:text-3xl">{money(dashboard.total_idr)}</p></div>
        <div class="sm:border-l sm:border-white/20 sm:pl-8"><p class="text-xs font-semibold uppercase tracking-widest text-brand-200">Instansi pengaju</p><p class="mt-1 text-2xl font-bold tabular-nums sm:text-3xl">{dashboard.proposals}</p></div>
      </div>
    </div>
  </section>

  <section aria-label="Metrik utama" class="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
    {#each [
      { label: "Total realisasi", value: money(dashboard.total_idr), detail: "Anggaran terealisasi", mark: "Rp" },
      { label: "Proposal masuk", value: dashboard.proposals, detail: "Instansi sudah mengajukan", mark: "" },
      { label: "Belum masuk", value: dashboard.pending, detail: "Instansi belum mengajukan", mark: "" },
      { label: "Penyumbang", value: dashboard.donors, detail: "Instansi dengan realisasi", mark: "" },
    ] as item}
      <article class="card min-h-36 flex flex-col justify-between !p-5">
        <div class="flex items-start justify-between gap-3"><p class="text-sm font-semibold text-brand-700">{item.label}</p>{#if item.mark}<span class="grid size-9 shrink-0 place-items-center rounded-lg bg-brand-50 text-xs font-bold text-brand-700">{item.mark}</span>{/if}</div>
        <div><p class="mt-4 text-2xl font-bold tracking-tight tabular-nums text-brand-950 sm:text-3xl">{item.value}</p><p class="mt-1 text-xs muted">{item.detail}</p></div>
      </article>
    {/each}
  </section>

  <section aria-label="Visualisasi capaian" class="grid gap-4 xl:grid-cols-2">
    <div class="grid gap-4 xl:grid-rows-[auto_1fr]">
    <article class="card !p-5 sm:!p-6">
      <p class="text-xs font-bold uppercase tracking-widest text-brand-700">Partisipasi instansi</p>
      <h2 class="mt-1 text-lg font-bold text-brand-950">Pengajuan proposal</h2>
      <p class="mt-1 text-sm muted">{entityTotal} instansi terdaftar</p>
      <div class="mt-7 flex flex-col items-center gap-7 sm:flex-row sm:justify-around">
        <div class="grid size-44 shrink-0 place-items-center rounded-full" style={`background:conic-gradient(#243b53 ${participation}%, #e7edf4 ${participation}% 100%)`} role="img" aria-label={`${dashboard.proposals} dari ${entityTotal} instansi sudah mengajukan proposal, ${participation}%`}>
          <div class="grid size-32 place-content-center rounded-full bg-white text-center">
            <strong class="text-3xl tabular-nums text-brand-950">{entityTotal ? `${participation}%` : "—"}</strong>
            <span class="text-xs muted">sudah mengajukan</span>
          </div>
        </div>
        <div class="w-full max-w-xs space-y-4 text-sm">
          <div class="flex justify-between gap-4"><span class="flex items-center gap-2"><span class="size-3 rounded-full bg-[#243b53]"></span>Proposal masuk</span><strong class="tabular-nums">{dashboard.proposals}</strong></div>
          <div class="flex justify-between gap-4"><span class="flex items-center gap-2"><span class="size-3 rounded-full bg-[#e7edf4]"></span>Belum masuk</span><strong class="tabular-nums">{dashboard.pending}</strong></div>
        </div>
      </div>
    </article>
    <article class="card !p-5 sm:!p-6" aria-labelledby="donors-heading">
        <div class="flex flex-wrap items-end justify-between gap-3"><div><p class="text-xs font-bold uppercase tracking-widest text-brand-700">Realisasi anggaran</p><h2 id="donors-heading" class="mt-1 text-lg font-bold text-brand-950">Penyumbang terbesar</h2></div><strong class="text-xl tabular-nums text-brand-950">{money(dashboard.total_idr)}</strong></div>
        {#if topDonors.length}
          <div class="mt-7 space-y-5">
            {#each topDonors as donor}
              <div>
                <div class="mb-2 flex flex-wrap justify-between gap-x-4 text-sm"><span class="font-semibold text-brand-950">{donor.name}</span><strong class="tabular-nums text-brand-700">{money(donor.amount_idr)}</strong></div>
                <div class="h-5 overflow-hidden rounded bg-brand-100" role="img" aria-label={`${donor.name}: ${money(donor.amount_idr)}`}><div class="h-full rounded bg-accent" style={`width:${largestDonation ? (donor.amount_idr / largestDonation) * 100 : 0}%`}></div></div>
              </div>
            {/each}
          </div>
        {:else}
          <p class="py-10 text-center text-sm muted">Belum ada realisasi.</p>
        {/if}
    </article>
    </div>

    <article class="card !p-5 sm:!p-6" aria-labelledby="progress-heading">
      <p class="text-xs font-bold uppercase tracking-widest text-brand-700">Alur pengajuan</p>
      <h2 id="progress-heading" class="mt-1 text-lg font-bold text-brand-950">Capaian per tahap</h2>
      <p class="mt-1 text-sm muted">Posisi {dashboard.applications} pengajuan. Setiap pengajuan dihitung sekali.</p>
      <div class="mt-7 space-y-5">
        {#each stages as step}
          {@const rate = percent(step.count, dashboard.applications)}
          <div>
            <div class="mb-2 flex items-baseline justify-between gap-2"><span class="text-sm font-semibold">{step.label}</span><span class="text-sm font-bold tabular-nums text-brand-700">{step.count} pengajuan · {dashboard.applications ? `${rate}%` : "—"}</span></div>
            <div class="h-5 overflow-hidden rounded bg-brand-100" role="img" aria-label={`${step.label}: ${step.count} pengajuan dari ${dashboard.applications}`}><div class="h-full rounded bg-brand-700" style={`width:${Math.min(rate, 100)}%`}></div></div>
          </div>
        {/each}
      </div>
    </article>
  </section>

  <section aria-label="Rincian dashboard" class="grid gap-4 lg:grid-cols-2">
    {#each groups as group}
      <article class="card !p-0 overflow-hidden">
        <header class="flex items-start justify-between gap-3 border-b border-brand-100 px-5 py-4">
          <div><h3 class="font-bold text-brand-950">{group.title}</h3><p class="mt-1 text-xs muted">{group.description}</p></div>
          <span class="rounded-lg bg-brand-50 px-3 py-1 text-sm font-bold tabular-nums text-brand-700">{group.count}</span>
        </header>
        <div class="max-h-72 overflow-y-auto px-5">
          {#each group.items as item}
            <div class="flex items-center justify-between gap-3 border-b border-brand-100 py-3 text-sm last:border-0"><span class="min-w-0 truncate font-medium" title={item.name}>{item.name}</span>{#if "amount_idr" in item}<span class="shrink-0 font-semibold tabular-nums text-brand-700">{money(item.amount_idr)}</span>{/if}</div>
          {:else}
            <p class="py-6 text-center text-sm muted">Belum ada data.</p>
          {/each}
        </div>
      </article>
    {/each}
  </section>
</div>
