<script lang="ts">
	import { untrack } from 'svelte';
	import { prefersReducedMotion } from 'svelte/motion';
	import { MediaQuery } from 'svelte/reactivity';
	import { onNavigate } from '$app/navigation';
	import { page } from '$app/state';
	import { AppState, setApp } from '#lib/app-state.svelte.js';
	import Sidebar from '#lib/components/Sidebar.svelte';
	import Toaster from '#lib/components/Toaster.svelte';
	import type { LayoutProps } from './$types';

	let { data, children }: LayoutProps = $props();

	// Estado da área logada, entregue aos componentes por contexto
	const app = new AppState(() => data.user);
	setApp(app);

	const view = $derived(page.route.id?.startsWith('/(app)/trash') ? 'trash' : 'notes');
	const selectedId = $derived(page.params.id);
	const mobile = new MediaQuery('(max-width: 767px)');

	// A lista acompanha a aba e a busca: mudou uma das duas, carrega de novo.
	// O untrack faz o efeito depender só dessas duas (e não do que a carga lê por dentro).
	$effect(() => {
		const trash = view === 'trash';
		const query = app.notes.query;
		untrack(() => void app.notes.load(trash, query));
	});

	// No celular, lista e nota deslizam uma sobre a outra (View Transitions do navegador)
	onNavigate((navigation) => {
		const insideApp = navigation.to?.route.id?.startsWith('/(app)') ?? false;
		const fromNote = Boolean(navigation.from?.params?.id);
		const toNote = Boolean(navigation.to?.params?.id);
		if (!insideApp || fromNote === toNote) return;
		if (!document.startViewTransition || !mobile.current || prefersReducedMotion.current) return;

		const root = document.documentElement;
		root.dataset.navDirection = toNote ? 'forward' : 'back';
		return new Promise((done) => {
			const transition = document.startViewTransition(async () => {
				done();
				await navigation.complete;
			});
			void transition.finished.finally(() => delete root.dataset.navDirection);
		});
	});
</script>

<!-- No celular, lista e editor ocupam a tela inteira, um de cada vez -->
<div class={['app', { 'has-note': selectedId }]}>
	<div class="sidebar-slot">
		<Sidebar email={data.user.email} {view} {selectedId} />
	</div>
	<main class="main">
		{@render children()}
	</main>
</div>

<Toaster toasts={app.toasts} />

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
