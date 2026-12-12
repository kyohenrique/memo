<script lang="ts">
	import type { Snippet } from 'svelte';

	type Props = {
		icon: Snippet;
		title: string;
		text: string;
	};

	let { icon, title, text }: Props = $props();
</script>

<div class="empty">
	<div class="icon">{@render icon()}</div>
	<p class="title">{title}</p>
	<p class="text">{text}</p>
</div>

<style>
	.empty {
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: var(--space-2);
		height: 100%;
		padding: var(--space-10) var(--space-6);
		text-align: center;
	}

	.icon {
		display: grid;
		place-items: center;
		width: var(--space-16);
		height: var(--space-16);
		margin-bottom: var(--space-2);
		border-radius: 50%;
		background: color-mix(in srgb, var(--color-accent-text) 12%, transparent);
		color: var(--color-accent-text);
	}

	.title {
		font-size: var(--text-md);
		font-weight: var(--weight-semibold);
	}

	.text {
		max-width: 260px;
		font-size: var(--text-sm);
		color: var(--color-text-secondary);
	}
</style>
