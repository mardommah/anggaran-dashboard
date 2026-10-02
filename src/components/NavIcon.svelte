<script lang="ts">
  export let name: "dashboard" | "proposals" | "applications" | "entities" | "users" | "profile" | "status";
</script>

<svg class="nav-icon" aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
  {#if name === "dashboard"}
    <rect x="3" y="3" width="7" height="7" rx="1" />
    <rect x="14" y="3" width="7" height="7" rx="1" />
    <rect x="3" y="14" width="7" height="7" rx="1" />
    <rect x="14" y="14" width="7" height="7" rx="1" />
  {:else if name === "proposals"}
    <path d="M4 6h16M4 10h16M4 14h10M4 18h7" />
  {:else if name === "applications"}
    <path d="M7 3h7l4 4v14H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Z" />
    <path d="M14 3v5h5M9 12h6M9 16h6" />
  {:else if name === "entities"}
    <path d="M4 21V5a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v16M2 21h20M9 21v-5h6v5M8 8h2M14 8h2M8 12h2M14 12h2" />
  {:else if name === "profile"}
    <circle cx="12" cy="8" r="4" /><path d="M4 21v-2a8 8 0 0 1 16 0v2" />
  {:else if name === "status"}
    <circle cx="12" cy="12" r="9" /><path d="m8 12 3 3 5-6" />
  {:else}
    <circle cx="9" cy="8" r="3" />
    <path d="M3 20v-2a6 6 0 0 1 12 0v2M17 5a3 3 0 0 1 0 6M18 14a5 5 0 0 1 3 5v1" />
  {/if}
</svg>
