<script lang="ts">
	import FileText from '@lucide/svelte/icons/file-text';
	import EmptyState from '#lib/components/EmptyState.svelte';
	import { m } from '#lib/paraglide/messages.js';
</script>

<svelte:head>
	<title>{m.notes_title()} · {m.app_name()}</title>
</svelte:head>

<!-- No computador, ocupa a área do editor enquanto nenhuma nota está aberta -->
<EmptyState title={m.select_note_title()} text={m.select_note_text()}>
	{#snippet icon()}<FileText size={28} />{/snippet}
</EmptyState>
