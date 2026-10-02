<script lang="ts">
  import { money } from "../lib/format";
  import type { DashboardData } from "../lib/types";
  export let dashboard: DashboardData;
  const percent = (n: number, d: number) =>
    d ? Math.round((n / d) * 100) + "%" : "—";
</script>

<div class="grid grid-cols-2 lg:grid-cols-4 gap-3">
  {#each [{ label: "Sumbangan", value: money(dashboard.total_idr) }, { label: "Proposal masuk", value: dashboard.proposals }, { label: "Belum masuk", value: dashboard.pending }, { label: "Penyumbang", value: dashboard.donors }] as item}<div
      class="card"
    >
      <p class="muted text-sm">{item.label}</p>
      <p class="text-xl font-bold mt-2">{item.value}</p>
    </div>{/each}
</div>
<section class="card">
  <h2 class="font-bold mb-3">Perbandingan proposal masuk</h2>
  <p>Penyumbang: {percent(dashboard.donors, dashboard.proposals)}</p>
  {#each [1, 2, 3] as stage}<p>
      Follow up {stage}: {percent(
        dashboard.followUps.find((x) => x.stage === stage)?.count || 0,
        dashboard.proposals,
      )}
    </p>{/each}
</section>
<div class="grid gap-3 lg:grid-cols-2">
  {#each [{ title: "Penyumbang", items: dashboard.lists.donors }, { title: "Proposal masuk", items: dashboard.lists.proposals }, { title: "Proposal belum masuk", items: dashboard.lists.pending }, { title: "Follow up 1", items: dashboard.lists.followUps.filter((x) => x.stage === 1) }, { title: "Follow up 2", items: dashboard.lists.followUps.filter((x) => x.stage === 2) }, { title: "Follow up 3", items: dashboard.lists.followUps.filter((x) => x.stage === 3) }] as group}<section
      class="card"
    >
      <h3 class="font-bold mb-2">{group.title}</h3>
      {#each group.items as item}<p
          class="py-2 border-b border-slate-100 text-sm"
        >
          {item.name}{#if item.amount_idr}
            · {money(item.amount_idr)}{/if}
        </p>{:else}<p class="muted text-sm">Belum ada data.</p>{/each}
    </section>{/each}
</div>
