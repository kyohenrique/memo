<script lang="ts">
	import FileQuestionMark from '@lucide/svelte/icons/file-question-mark';
	import TriangleExclamationPoint from '@lucide/svelte/icons/triangle-exclamation-point';
	import { resolve } from '$app/paths';
	import { m } from '#lib/paraglide/messages.js';
	import EmptyState from './EmptyState.svelte';

	let { status }: { status: number } = $props();

	const notFound = $derived(status === 404);
</script>

<svelte:head>
	<title>{notFound ? m.error_not_found_title() : m.error_generic_title()} · {m.app_name()}</title>
</svelte:head>

<div class="error">
	<EmptyState
		title={notFound ? m.error_not_found_title() : m.error_generic_title()}
		text={notFound ? m.error_not_found_text() : m.error_generic_text()}
	>
		{#snippet icon()}
			{#if notFound}<FileQuestionMark size={28} />{:else}<TriangleExclamationPoint size={28} />{/if}
		{/snippet}
	</EmptyState>
	<a class="back" href={resolve('/(app)')}>{m.error_back()}</a>
</div>

<style>
	.error {
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: var(--space-2);
		height: 100%;
		min-height: 60dvh;
		padding-bottom: var(--space-10);
	}

	.error :global(.empty) {
		height: auto;
		padding-bottom: var(--space-2);
	}

	.back {
		display: inline-flex;
		align-items: center;
		min-height: var(--touch-target);
		padding: 0 var(--space-4);
		border-radius: var(--radius);
		font-weight: var(--weight-medium);
		text-decoration: none;
	}

	.back:hover {
		background: var(--color-hover);
	}
</style>
