<script lang="ts">
  export let label: string;
  export let placeholder: string;
  export let items: Array<{ id: string; name: string }>;
  export let value: string;
  $: inputId = `search-${label.toLowerCase().replace(/\s+/g, "-")}`;
  $: optionsId = `options-${label.toLowerCase().replace(/\s+/g, "-")}`;
  let query = "";
  let expanded = false;
  let syncedValue = "";
  $: if (value !== syncedValue) {
    syncedValue = value;
    query = items.find((item) => item.id === value)?.name || "";
  }
  $: matches = items.filter((item) => item.name.toLocaleLowerCase("id").includes(query.trim().toLocaleLowerCase("id"))).slice(0, 6);
  function search(event: Event) {
    query = (event.currentTarget as HTMLInputElement).value;
    value = "";
    syncedValue = "";
    expanded = true;
  }
  function choose(item: { id: string; name: string }) {
    value = item.id;
    syncedValue = item.id;
    query = item.name;
    expanded = false;
  }
</script>

<div class="field">
  <label for={inputId}>{label}</label>
  <input id={inputId} type="search" autocomplete="off" {placeholder} value={query} oninput={search} onfocus={() => expanded = true} onblur={() => setTimeout(() => expanded = false, 120)} role="combobox" aria-autocomplete="list" aria-expanded={expanded} aria-controls={optionsId} />
  {#if expanded}<div id={optionsId} role="listbox" class="mt-1 max-h-40 overflow-y-auto rounded-xl border border-brand-200 bg-white p-1 shadow-sm">
    {#each matches as item, index}<button type="button" role="option" aria-selected={value === item.id} class="flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-sm hover:bg-brand-50 focus:bg-brand-50" onpointerdown={(event) => { event.preventDefault(); choose(item); }} onclick={() => choose(item)}><span>{item.name}</span>{#if label === "Proposal" && !query.trim() && index === 0}<span class="rounded-md bg-brand-50 px-2 py-0.5 text-xs font-semibold text-brand-700">Terbaru</span>{/if}</button>
    {:else}<p class="px-3 py-2 text-sm muted">Tidak ada hasil. Coba nama lain.</p>{/each}
  </div>{/if}
</div>
