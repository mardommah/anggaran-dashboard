<script lang="ts">
  import { dateOnly, parseDateOnly } from "../lib/format";
  export let value: string;
  export let min = "";
  export let required = false;
  export let onchange: (() => void) | undefined = undefined;
  let input: HTMLInputElement;
  let display = "";
  let syncedValue = "";
  $: if (value !== syncedValue) {
    syncedValue = value;
    display = value ? dateOnly(value) : "";
  }
  $: if (input) input.setCustomValidity(display && !value ? "Gunakan tanggal valid dengan format dd/mm/yyyy" : value && min && value < min ? `Tanggal minimal ${dateOnly(min)}` : "");
  function update(event: Event) {
    display = (event.currentTarget as HTMLInputElement).value;
    value = parseDateOnly(display);
    syncedValue = value;
    onchange?.();
  }
</script>

<input bind:this={input} type="text" inputmode="numeric" placeholder="dd/mm/yyyy" maxlength="10" value={display} oninput={update} {required} />
