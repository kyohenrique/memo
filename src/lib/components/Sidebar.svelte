<script lang="ts">
	import LogOut from '@lucide/svelte/icons/log-out';
	import NotebookPen from '@lucide/svelte/icons/notebook-pen';
	import Plus from '@lucide/svelte/icons/plus';
	import Search from '@lucide/svelte/icons/search';
	import SearchX from '@lucide/svelte/icons/search-x';
	import Trash from '@lucide/svelte/icons/trash';
	import { flip } from 'svelte/animate';
	import { prefersReducedMotion } from 'svelte/motion';
	import { fade } from 'svelte/transition';
	import { resolve } from '$app/paths';
	import { getApp } from '#lib/app-state.svelte.js';
	import { formatNumber, pluralForm } from '#lib/format.js';
	import { TRASH_RETENTION_DAYS } from '#lib/notes.js';
	import { m } from '#lib/paraglide/messages.js';
	import { getLocale } from '#lib/paraglide/runtime.js';
	import AccountMenu from './AccountMenu.svelte';
	import Button from './Button.svelte';
	import ConfirmDialog from './ConfirmDialog.svelte';
	import EmptyState from './EmptyState.svelte';
	import LanguageSelect from './LanguageSelect.svelte';
	import NoteListItem from './NoteListItem.svelte';
	import ThemeToggle from './ThemeToggle.svelte';

	type Props = {
		email: string;
		view: 'notes' | 'trash';
		selectedId?: string;
	};

	let { email, view, selectedId }: Props = $props();

	const app = getApp();
	const notes = app.notes;
	const locale = getLocale();

	/** O que está escrito no campo (a busca em si espera a pessoa parar de digitar) */
	let search = $state('');
	let searchTimer: ReturnType<typeof setTimeout> | undefined;
	let creating = $state(false);
	let emptyTrashDialogOpen = $state(false);

	const duration = $derived(prefersReducedMotion.current ? 0 : 200);
	// Logo depois de trocar de aba, os itens carregados ainda são da outra: não mostra
	const ready = $derived(notes.itemsAreTrash === (view === 'trash'));
	// "Esvaziar lixeira" conta todas as notas da lixeira, não só as que a busca mostra
	const emptyTrashText = $derived(
		pluralForm(notes.counts.trash, locale) === 'one'
			? m.empty_trash_dialog_text_one()
			: m.empty_trash_dialog_text_other({ count: formatNumber(notes.counts.trash, locale) })
	);

	// Busca no servidor 300 ms depois da última tecla (não uma requisição por letra)
	function handleSearch() {
		clearTimeout(searchTimer);
		searchTimer = setTimeout(() => (notes.query = search.trim()), 300);
	}

	async function createNote() {
		creating = true;
		await app.createNote();
		creating = false;
	}
</script>

<aside class="sidebar">
	<header class="header">
		<h1 class="brand">{m.app_name()}</h1>
		<Button variant="primary" disabled={creating} onclick={createNote}>
			<Plus size={18} />
			{m.notes_new()}
		</Button>
	</header>

	<div class="search" role="search">
		<Search size={16} />
		<input
			type="search"
			bind:value={search}
			oninput={handleSearch}
			placeholder={m.search_label()}
			aria-label={m.search_label()}
		/>
	</div>

	<nav class="tabs" aria-label={m.nav_label()}>
		<a href={resolve('/(app)')} aria-current={view === 'notes' ? 'true' : undefined}>
			{m.tab_notes({ count: notes.counts.notes })}
		</a>
		<a href={resolve('/(app)/trash')} aria-current={view === 'trash' ? 'true' : undefined}>
			{m.tab_trash({ count: notes.counts.trash })}
		</a>
	</nav>

	{#if view === 'trash' && notes.counts.trash > 0}
		<div class="trash-bar">
			<p>{m.trash_hint({ days: TRASH_RETENTION_DAYS })}</p>
			<Button variant="ghost" onclick={() => (emptyTrashDialogOpen = true)}>
				{m.trash_empty()}
			</Button>
		</div>
	{/if}

	<div class="list-area">
		{#if !ready}
			<!-- Carregando: a área fica vazia por um instante -->
		{:else if notes.items.length > 0}
			<!--
				{#key}: ao trocar de aba a lista é recriada inteira, sem animar item por item.
				Dentro da mesma aba, cada item entra e sai com fade, e os outros deslizam
				para o novo lugar (flip), por exemplo quando a nota editada sobe para o topo.
				preload "tap": a nota é buscada ao tocar/clicar, não ao passar o mouse.
			-->
			{#key notes.itemsAreTrash}
				<ul class="list" data-sveltekit-preload-data="tap">
					{#each notes.items as note (note.id)}
						<li animate:flip={{ duration }} transition:fade={{ duration }}>
							<NoteListItem
								{note}
								date={view === 'trash' && note.deletedAt ? note.deletedAt : note.updatedAt}
								inTrash={view === 'trash'}
								selected={note.id === selectedId}
							/>
						</li>
					{/each}
				</ul>
			{/key}
		{:else if notes.query}
			<EmptyState title={m.empty_search_title()} text={m.empty_search_text({ query: notes.query })}>
				{#snippet icon()}<SearchX size={28} />{/snippet}
			</EmptyState>
		{:else if view === 'trash'}
			<EmptyState title={m.empty_trash_title()} text={m.empty_trash_text()}>
				{#snippet icon()}<Trash size={28} />{/snippet}
			</EmptyState>
		{:else}
			<EmptyState title={m.empty_notes_title()} text={m.empty_notes_text()}>
				{#snippet icon()}<NotebookPen size={28} />{/snippet}
			</EmptyState>
		{/if}
	</div>

	<footer class="footer">
		<div class="account">
			<span class="email" title={email}>{email}</span>
			<AccountMenu />
		</div>
		<div class="controls">
			<ThemeToggle />
			<!-- Trocar o idioma recarrega a página: antes, salva a nota aberta -->
			<LanguageSelect beforeChange={() => app.flush()} />
			<span class="spacer"></span>
			<Button variant="ghost" onclick={() => app.logout()}>
				<LogOut size={16} />
				{m.logout()}
			</Button>
		</div>
	</footer>
</aside>

<ConfirmDialog
	bind:open={emptyTrashDialogOpen}
	title={m.empty_trash_dialog_title()}
	text={emptyTrashText}
	confirmLabel={m.trash_empty()}
	busyLabel={m.dialog_deleting()}
	onConfirm={() => app.emptyTrash()}
/>

<style>
	.sidebar {
		display: flex;
		flex-direction: column;
		height: 100%;
		border-right: 1px solid var(--color-border);
		background: var(--color-sidebar);
	}

	.header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-3);
		padding: var(--space-4) var(--space-4) var(--space-3);
	}

	.brand {
		font-size: var(--text-lg);
		font-weight: var(--weight-semibold);
	}

	.search {
		position: relative;
		display: flex;
		align-items: center;
		margin: 0 var(--space-4);
		color: var(--color-text-secondary);
	}

	.search :global(svg) {
		position: absolute;
		left: var(--space-3);
		pointer-events: none;
	}

	.search input {
		width: 100%;
		min-height: var(--touch-target);
		padding: 0 var(--space-3) 0 var(--space-10);
		border: 1px solid var(--color-border);
		border-radius: var(--radius);
		background: var(--color-bg);
		color: var(--color-text);
		font-size: var(--text-md);
	}

	.tabs {
		display: flex;
		gap: var(--space-1);
		padding: var(--space-3) var(--space-4);
	}

	.tabs a {
		flex: 1;
		display: flex;
		align-items: center;
		justify-content: center;
		min-height: var(--touch-target);
		border-radius: var(--radius);
		color: var(--color-text-secondary);
		font-size: var(--text-sm);
		font-weight: var(--weight-medium);
		text-decoration: none;
	}

	.tabs a:hover {
		background: var(--color-hover);
		color: var(--color-text);
	}

	.tabs a[aria-current='true'] {
		background: var(--color-selected);
		color: var(--color-text);
	}

	/* Acima da lista da lixeira: quanto tempo as notas ficam e o botão de esvaziar */
	.trash-bar {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-2);
		/* à esquerda, alinhado com o título das notas da lista */
		padding: 0 var(--space-2) var(--space-2) var(--space-5);
		font-size: var(--text-sm);
		color: var(--color-text-secondary);
	}

	/* Texto vermelho: o botão apaga de vez (a janela de confirmação vem antes) */
	.trash-bar :global(button),
	.trash-bar :global(button:hover:not(:disabled)) {
		padding: 0 var(--space-3);
		color: var(--color-danger-text);
		font-size: var(--text-sm);
	}

	.list-area {
		flex: 1;
		min-height: 0;
		overflow-y: auto;
		padding: 0 var(--space-2) var(--space-2);
	}

	.list {
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.footer {
		display: flex;
		flex-direction: column;
		gap: var(--space-1);
		padding: var(--space-2) var(--space-2) var(--space-3);
		border-top: 1px solid var(--color-border);
	}

	.account,
	.controls {
		display: flex;
		align-items: center;
		gap: var(--space-1);
	}

	.account {
		justify-content: space-between;
		padding-left: var(--space-2);
	}

	.email {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		font-size: var(--text-sm);
		color: var(--color-text-secondary);
	}

	.spacer {
		flex: 1;
	}

	@media (max-width: 767px) {
		.sidebar {
			border-right: none;
		}

		.search input {
			font-size: 16px;
		}
	}
</style>
