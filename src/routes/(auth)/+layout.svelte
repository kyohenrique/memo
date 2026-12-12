<script lang="ts">
	import LanguageSelect from '#lib/components/LanguageSelect.svelte';
	import { m } from '#lib/paraglide/messages.js';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();
</script>

<div class="page">
	<main class="card">
		<header class="header">
			<p class="brand">{m.app_name()}</p>
			<p class="tagline">{m.app_tagline()}</p>
		</header>
		{@render children()}
	</main>
	<LanguageSelect />
</div>

<style>
	.page {
		min-height: 100dvh;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: var(--space-4);
		padding: var(--space-6) var(--space-4);
		background: var(--color-sidebar);
	}

	.card {
		width: 100%;
		max-width: 380px;
		display: flex;
		flex-direction: column;
		gap: var(--space-6);
		padding: var(--space-8);
		border: 1px solid var(--color-border);
		border-radius: var(--radius-card);
		background: var(--color-bg);
	}

	.header {
		display: flex;
		flex-direction: column;
		gap: var(--space-1);
		text-align: center;
	}

	.brand {
		font-size: var(--text-lg);
		font-weight: var(--weight-semibold);
	}

	.tagline {
		font-size: var(--text-sm);
		color: var(--color-text-secondary);
	}

	@media (max-width: 767px) {
		.card {
			padding: var(--space-6);
		}
	}
</style>
