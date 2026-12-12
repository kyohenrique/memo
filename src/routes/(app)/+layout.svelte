<script lang="ts">
	import { page } from '$app/state';
	import Sidebar from '#lib/components/Sidebar.svelte';
	import type { LayoutProps } from './$types';

	let { data, children }: LayoutProps = $props();

	const view = $derived(page.route.id?.startsWith('/(app)/trash') ? 'trash' : 'notes');
	const selectedId = $derived(page.params.id);
</script>

<!-- No celular, lista e editor ocupam a tela inteira, um de cada vez -->
<div class={['app', { 'has-note': selectedId }]}>
	<div class="sidebar-slot">
		<Sidebar notes={data.notes} email={data.user.email} {view} {selectedId} />
	</div>
	<main class="main">
		{@render children()}
	</main>
</div>

<style>
	.app {
		display: grid;
		grid-template-columns: var(--sidebar-width) minmax(0, 1fr);
		height: 100dvh;
	}

	.sidebar-slot,
	.main {
		min-height: 0;
	}

	.main {
		display: flex;
		flex-direction: column;
		min-width: 0;
	}

	@media (max-width: 767px) {
		.app {
			grid-template-columns: minmax(0, 1fr);
		}

		.app.has-note .sidebar-slot,
		.app:not(.has-note) .main {
			display: none;
		}
	}
</style>
