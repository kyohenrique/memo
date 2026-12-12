<script lang="ts">
	import LogOut from '@lucide/svelte/icons/log-out';
	import NotebookPen from '@lucide/svelte/icons/notebook-pen';
	import Plus from '@lucide/svelte/icons/plus';
	import Search from '@lucide/svelte/icons/search';
	import SearchX from '@lucide/svelte/icons/search-x';
	import Trash from '@lucide/svelte/icons/trash';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { apiRequest } from '#lib/api-client.js';
	import { noteMatches, type Note } from '#lib/notes.js';
	import { m } from '#lib/paraglide/messages.js';
	import AccountMenu from './AccountMenu.svelte';
	import Button from './Button.svelte';
	import EmptyState from './EmptyState.svelte';
	import LanguageSelect from './LanguageSelect.svelte';
	import NoteListItem from './NoteListItem.svelte';
	import ThemeToggle from './ThemeToggle.svelte';

	type Props = {
		notes: Note[];
		email: string;
		view: 'notes' | 'trash';
		selectedId?: string;
	};

	let { notes, email, view, selectedId }: Props = $props();

	let query = $state('');

	// Notas ativas: mais recente primeiro (última edição)
	const activeNotes = $derived(
		notes
			.filter((note) => note.deletedAt === null)
			.toSorted((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime())
	);

	// Lixeira: apagada mais recentemente primeiro
	const trashedNotes = $derived(
		notes
			.filter((note) => note.deletedAt !== null)
			.toSorted((a, b) => (b.deletedAt?.getTime() ?? 0) - (a.deletedAt?.getTime() ?? 0))
	);

	const viewNotes = $derived(view === 'trash' ? trashedNotes : activeNotes);
	const visibleNotes = $derived(viewNotes.filter((note) => noteMatches(note, query)));

	// Encerra a sessão no servidor (que também apaga o cookie) e volta para o login
	async function logout() {
		await apiRequest(resolve('/api/auth/logout'), 'POST');
		await goto(resolve('/(auth)/login'), { invalidateAll: true });
	}
</script>

<aside class="sidebar">
	<header class="header">
		<h1 class="brand">{m.app_name()}</h1>
		<Button variant="primary">
			<Plus size={18} />
			{m.notes_new()}
		</Button>
	</header>

	<div class="search" role="search">
		<Search size={16} />
		<input
			type="search"
			bind:value={query}
			placeholder={m.search_label()}
			aria-label={m.search_label()}
		/>
	</div>

	<nav class="tabs" aria-label={m.nav_label()}>
		<a href={resolve('/(app)')} aria-current={view === 'notes' ? 'true' : undefined}>
			{m.tab_notes({ count: activeNotes.length })}
		</a>
		<a href={resolve('/(app)/trash')} aria-current={view === 'trash' ? 'true' : undefined}>
			{m.tab_trash({ count: trashedNotes.length })}
		</a>
	</nav>

	<div class="list-area">
		{#if visibleNotes.length > 0}
			<ul class="list">
				{#each visibleNotes as note (note.id)}
					<NoteListItem
						{note}
						date={view === 'trash' && note.deletedAt ? note.deletedAt : note.updatedAt}
						inTrash={view === 'trash'}
						selected={note.id === selectedId}
					/>
				{/each}
			</ul>
		{:else if viewNotes.length > 0}
			<EmptyState
				title={m.empty_search_title()}
				text={m.empty_search_text({ query: query.trim() })}
			>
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
			<LanguageSelect />
			<span class="spacer"></span>
			<Button variant="ghost" onclick={logout}>
				<LogOut size={16} />
				{m.logout()}
			</Button>
		</div>
	</footer>
</aside>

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
