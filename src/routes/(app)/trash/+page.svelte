<script lang="ts">
	import Trash from '@lucide/svelte/icons/trash';
	import EmptyState from '#lib/components/EmptyState.svelte';
	import { m } from '#lib/paraglide/messages.js';
</script>

<svelte:head>
	<title>{m.trash_title()} · {m.app_name()}</title>
</svelte:head>

<EmptyState title={m.select_note_title()} text={m.select_trash_note_text()}>
	{#snippet icon()}<Trash size={28} />{/snippet}
</EmptyState>
