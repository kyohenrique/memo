<script lang="ts">
	import Editor from '#lib/components/Editor.svelte';
	import { getNoteTitle } from '#lib/notes.js';
	import { m } from '#lib/paraglide/messages.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const title = $derived(getNoteTitle(data.note.content) || m.note_untitled());
</script>

<svelte:head>
	<title>{title} · {m.app_name()}</title>
</svelte:head>

<Editor note={data.note} inTrash />
