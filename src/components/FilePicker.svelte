<script lang="ts">
  export let label: string;
  export let onchange: (event: Event) => void | Promise<void>;
  export let disabled = false;
  let input: HTMLInputElement;
  let filename = "Belum ada gambar dipilih";
  async function changed(event: Event) {
    filename = input.files?.[0]?.name || "Belum ada gambar dipilih";
    await onchange(event);
    if (!input.value) filename = "Belum ada gambar dipilih";
  }
</script>

<div class="field">
  <span>{label}</span>
  <div class="flex flex-wrap items-center gap-3 rounded-xl border border-brand-200 bg-brand-50 p-2">
    <button type="button" class="btn tap" {disabled} onclick={() => input.click()} aria-label={`Pilih gambar untuk ${label}`}>Pilih gambar</button>
    <span class="text-sm muted break-all" aria-live="polite">{filename}</span>
  </div>
  <input bind:this={input} class="sr-only" type="file" accept="image/*,.heic,.heif" {disabled} onchange={changed} aria-label={label} tabindex="-1" />
</div>
