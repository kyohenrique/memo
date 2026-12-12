<script lang="ts">
	import Editor from '#lib/components/Editor.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<!-- {#key}: um editor novo para cada nota (o estado da edição nunca passa de uma nota para outra) -->
{#key data.note.id}
	<Editor note={data.note} />
{/key}
