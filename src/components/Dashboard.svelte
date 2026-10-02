<script lang="ts">
  import { money } from "../lib/format";
  import type { DashboardData } from "../lib/types";

  export let dashboard: DashboardData;

  const percent = (count: number, total: number) =>
    total ? Math.round((count / total) * 100) : 0;
  const followCount = (stage: number) =>
    dashboard.followUps.find((item) => item.stage === stage)?.count || 0;
  $: groups = [
    { title: "Penyumbang", description: "Entitas dengan realisasi", items: dashboard.lists.donors, count: dashboard.donors },
    { title: "Proposal masuk", description: "Entitas yang sudah mengajukan", items: dashboard.lists.proposals, count: dashboard.proposals },
    { title: "Belum masuk", description: "Entitas tanpa pengajuan", items: dashboard.lists.pending, count: dashboard.pending },
    ...[1, 2, 3].map((stage) => ({
      title: `Follow up ${stage}`,
      description: "Entitas dalam tahap ini",
      items: dashboard.lists.followUps.filter((item) => item.stage === stage),
      count: followCount(stage),
    })),
  ];
</script>

<div class="space-y-6">
  <section class="relative overflow-hidden rounded-2xl bg-brand-950 px-6 py-7 text-white sm:px-8 sm:py-9">
    <div class="absolute -right-16 -top-24 size-72 rounded-full border-[42px] border-white/5" aria-hidden="true"></div>
    <div class="absolute bottom-0 right-0 h-1 w-36 bg-accent" aria-hidden="true"></div>
    <div class="relative max-w-2xl">
      <p class="text-xs font-bold uppercase tracking-[.2em] text-brand-200">Ringkasan SmartPro</p>
      <h2 class="mt-3 text-2xl font-bold tracking-tight sm:text-3xl">Pantau pengajuan dan realisasi</h2>
      <p class="mt-3 text-sm leading-6 text-brand-200">Lihat capaian anggaran, pengajuan masuk, dan tindak lanjut dalam satu tampilan.</p>
      <div class="mt-7 flex flex-wrap items-end gap-x-8 gap-y-4 border-t border-white/15 pt-5">
        <div><p class="text-xs font-semibold uppercase tracking-widest text-brand-200">Total realisasi</p><p class="mt-1 text-2xl font-bold tabular-nums sm:text-3xl">{money(dashboard.total_idr)}</p></div>
        <div class="sm:border-l sm:border-white/20 sm:pl-8"><p class="text-xs font-semibold uppercase tracking-widest text-brand-200">Entitas pengaju</p><p class="mt-1 text-2xl font-bold tabular-nums sm:text-3xl">{dashboard.proposals}</p></div>
      </div>
    </div>
  </section>

  <section aria-label="Metrik utama" class="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
    {#each [
      { label: "Total realisasi", value: money(dashboard.total_idr), detail: "Anggaran terealisasi", mark: "Rp" },
      { label: "Proposal masuk", value: dashboard.proposals, detail: "Entitas sudah mengajukan", mark: "01" },
      { label: "Belum masuk", value: dashboard.pending, detail: "Entitas belum mengajukan", mark: "02" },
      { label: "Penyumbang", value: dashboard.donors, detail: "Entitas dengan realisasi", mark: "03" },
    ] as item}
      <article class="card min-h-36 flex flex-col justify-between !p-5">
        <div class="flex items-start justify-between gap-3"><p class="text-sm font-semibold text-brand-700">{item.label}</p><span class="grid size-9 shrink-0 place-items-center rounded-lg bg-brand-50 text-xs font-bold text-brand-700">{item.mark}</span></div>
        <div><p class="mt-4 text-2xl font-bold tracking-tight tabular-nums text-brand-950 sm:text-3xl">{item.value}</p><p class="mt-1 text-xs muted">{item.detail}</p></div>
      </article>
    {/each}
  </section>

  <section class="card !p-5 sm:!p-6" aria-labelledby="progress-heading">
    <div class="mb-6"><p class="text-xs font-bold uppercase tracking-widest text-brand-700">Alur pengajuan</p><h2 id="progress-heading" class="mt-1 text-lg font-bold text-brand-950">Capaian per tahap</h2><p class="mt-1 text-sm muted">Persentase terhadap {dashboard.proposals} entitas dengan proposal masuk.</p></div>
    <div class="grid gap-5 lg:grid-cols-4">
      {#each [
        { label: "Penyumbang", count: dashboard.donors },
        ...[1, 2, 3].map((stage) => ({ label: `Follow up ${stage}`, count: followCount(stage) })),
      ] as step}
        {@const rate = percent(step.count, dashboard.proposals)}
        <div>
          <div class="mb-2 flex items-baseline justify-between gap-2"><span class="text-sm font-semibold">{step.label}</span><span class="text-sm font-bold tabular-nums text-brand-700">{dashboard.proposals ? `${rate}%` : "—"}</span></div>
          <div class="h-2 overflow-hidden rounded-full bg-brand-100" role="progressbar" aria-label={step.label} aria-valuenow={Math.min(rate, 100)} aria-valuemin="0" aria-valuemax="100"><div class="h-full rounded-full bg-brand-700" style={`width:${Math.min(rate, 100)}%`}></div></div>
          <p class="mt-2 text-xs muted">{step.count} entitas</p>
        </div>
      {/each}
    </div>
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
