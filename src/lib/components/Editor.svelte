<script lang="ts">
	import ChevronLeft from '@lucide/svelte/icons/chevron-left';
	import RotateCcw from '@lucide/svelte/icons/rotate-ccw';
	import Trash from '@lucide/svelte/icons/trash';
	import { onMount, untrack } from 'svelte';
	import { prefersReducedMotion } from 'svelte/motion';
	import { fade, slide } from 'svelte/transition';
	import { beforeNavigate } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { getApp } from '#lib/app-state.svelte.js';
	import { formatFullDate, formatNumber, formatRelativeTime, pluralForm } from '#lib/format.js';
	import { NoteEditor } from '#lib/note-editor.svelte.js';
	import { countWords, getNoteTitle, MAX_NOTE_LENGTH, type Note } from '#lib/notes.js';
	import { m } from '#lib/paraglide/messages.js';
	import { getLocale } from '#lib/paraglide/runtime.js';
	import Button from './Button.svelte';
	import ConfirmDialog from './ConfirmDialog.svelte';
	import ConflictDialog from './ConflictDialog.svelte';
	import StatusIndicator from './StatusIndicator.svelte';

	type Props = {
		note: Note;
		/** Na lixeira o texto é só leitura e os botões são "Apagar de vez" e "Restaurar" */
		inTrash?: boolean;
	};

	let { note, inTrash = false }: Props = $props();

	const app = getApp();
	const locale = getLocale();

	// Uma instância por nota: a página recria o Editor quando a nota muda ({#key}).
	// Por isso `note` é lido uma vez só, aqui (o untrack deixa isso explícito).
	const editor = untrack(
		() =>
			new NoteEditor(note, {
				userId: app.user.id,
				onSaved: (saved) => app.notes.applySaved(saved),
				onError: (error, retry) => app.reportError(error, retry)
			})
	);

	/** Uma ação (lixeira, restaurar, conflito) está em andamento */
	let busy = $state(false);
	/** Janela "Apagar esta nota de vez?" aberta */
	let purgeDialogOpen = $state(false);

	const title = $derived(getNoteTitle(editor.content) || m.note_untitled());
	const words = $derived(countWords(editor.content));
	const wordCount = $derived(
		pluralForm(words, locale) === 'one'
			? m.word_count_one({ count: formatNumber(words, locale) })
			: m.word_count_other({ count: formatNumber(words, locale) })
	);
	const edited = $derived(m.editor_edited({ time: formatRelativeTime(editor.version, locale) }));
	const duration = $derived(prefersReducedMotion.current ? 0 : 150);

	// ⌘S no Mac e no iPad/iPhone; Ctrl+S nos demais
	const shortcut = /Mac|iPhone|iPad/.test(navigator.userAgent) ? '⌘S' : 'Ctrl+S';

	onMount(() => {
		if (inTrash) return;
		app.activeEditor = editor;
		return () => {
			if (app.activeEditor === editor) app.activeEditor = null;
			editor.dispose();
			if (editor.blank && !editor.removed) void app.discardBlankNote(editor.id);
		};
	});

	// Trocar de nota, de aba ou de página: salva antes (o salvamento continua sozinho)
	beforeNavigate(() => {
		if (!inTrash) void editor.save();
	});

	function handleKeydown(event: KeyboardEvent) {
		if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
			event.preventDefault(); // sem isso, o navegador abriria "Salvar página como"
			if (!inTrash) void editor.save();
		}
	}

	// Aba indo para o fundo (outro app no celular, janela minimizada): grava o rascunho e salva
	function handleVisibilityChange() {
		if (document.visibilityState === 'hidden' && !inTrash) {
			editor.writeDraftNow();
			void editor.save();
		}
	}

	// Fechar ou recarregar com alteração pendente: o navegador pergunta antes de sair
	function handleBeforeUnload(event: BeforeUnloadEvent) {
		if (inTrash || (!editor.dirty && !editor.saving)) return;
		editor.writeDraftNow();
		event.preventDefault();
	}

	async function run(action: () => Promise<void>) {
		busy = true;
		await action();
		busy = false;
	}

	// Nota vazia (por exemplo, recém-criada): o cursor já começa no texto
	function focusWhenEmpty(textarea: HTMLTextAreaElement) {
		if (!inTrash && textarea.value === '') textarea.focus();
	}
</script>

<svelte:head>
	<title>{title} · {m.app_name()}</title>
</svelte:head>

<svelte:window
	onkeydown={handleKeydown}
	onbeforeunload={handleBeforeUnload}
	onpagehide={() => editor.writeDraftNow()}
/>
<svelte:document onvisibilitychange={handleVisibilityChange} />

<div class="editor">
	<header class="toolbar">
		<a class="back" href={inTrash ? resolve('/(app)/trash') : resolve('/(app)')}>
			<ChevronLeft size={20} />
			{inTrash ? m.trash_title() : m.notes_title()}
		</a>

		<p class="edited" title={formatFullDate(editor.version, locale)}>{edited}</p>

		<div class="actions">
			{#if inTrash}
				<span class="badge">{m.editor_in_trash()}</span>
				<Button variant="secondary" disabled={busy} onclick={() => (purgeDialogOpen = true)}>
					{m.action_delete_forever()}
				</Button>
				<Button
					variant="primary"
					disabled={busy}
					onclick={() => run(() => app.restoreNote(editor.id))}
				>
					<RotateCcw size={16} />
					{m.editor_restore()}
				</Button>
			{:else}
				<StatusIndicator status={editor.status} />
				<Button variant="primary" onclick={() => void editor.save()}>{m.editor_save()}</Button>
				<Button
					variant="ghost"
					iconOnly
					disabled={busy}
					aria-label={m.editor_move_to_trash()}
					title={m.editor_move_to_trash()}
					onclick={() => run(() => app.trashNote(editor))}
				>
					<Trash size={18} />
				</Button>
			{/if}
		</div>
	</header>

	{#if editor.draft}
		<div class="draft" transition:slide={{ duration }}>
			<p>{m.draft_text({ time: formatRelativeTime(editor.draft.savedAt, locale) })}</p>
			<div class="draft-actions">
				<Button variant="ghost" onclick={() => editor.discardDraft()}>{m.draft_discard()}</Button>
				<Button variant="secondary" onclick={() => editor.recoverDraft()}>
					{m.draft_recover()}
				</Button>
			</div>
		</div>
	{/if}

	<!-- Ao trocar de nota, o texto novo entra com um fade rápido -->
	<textarea
		class="text"
		bind:value={editor.content}
		oninput={() => editor.changed()}
		readonly={inTrash}
		maxlength={MAX_NOTE_LENGTH}
		aria-label={m.editor_label()}
		placeholder={m.editor_placeholder()}
		in:fade|global={{ duration }}
		{@attach focusWhenEmpty}></textarea>

	<footer class="footer">
		<span>{wordCount}</span>
		<span class="edited-mobile">{edited}</span>
		{#if !inTrash}
			<span class="shortcut">{m.editor_shortcut({ shortcut })}</span>
		{/if}
	</footer>
</div>

{#if inTrash}
	<ConfirmDialog
		bind:open={purgeDialogOpen}
		title={m.purge_dialog_title()}
		text={m.purge_dialog_text()}
		confirmLabel={m.action_delete_forever()}
		busyLabel={m.dialog_deleting()}
		onConfirm={() => app.purgeNote(editor.id)}
	/>
{:else}
	<ConflictDialog
		open={editor.conflict}
		{busy}
		onKeepMine={() => run(() => editor.keepMine())}
		onLoadServer={() => run(() => editor.loadFromServer())}
	/>
{/if}

<style>
	.editor {
		display: flex;
		flex-direction: column;
		height: 100%;
		min-height: 0;
	}

	.toolbar {
		display: flex;
		align-items: center;
		gap: var(--space-3);
		padding: var(--space-2) var(--space-4) var(--space-2) var(--space-6);
	}

	.back {
		display: none;
	}

	.edited {
		flex: 1;
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		font-size: var(--text-sm);
		color: var(--color-text-secondary);
	}

	.actions {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		margin-left: auto;
	}

	.badge {
		padding: 0 var(--space-2);
		font-size: var(--text-sm);
		color: var(--color-text-secondary);
	}

	/* Aviso de rascunho: uma faixa discreta acima do texto */
	.draft {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-2) var(--space-4);
		margin: 0 var(--space-6);
		padding: var(--space-2) var(--space-2) var(--space-2) var(--space-4);
		border: 1px solid var(--color-border);
		border-left: 3px solid var(--color-unsaved);
		border-radius: var(--radius);
		background: var(--color-sidebar);
		font-size: var(--text-sm);
	}

	.draft-actions {
		display: flex;
		gap: var(--space-1);
	}

	/*
	 * O texto ocupa a largura toda (a barra de rolagem fica na borda da tela),
	 * mas o padding lateral centraliza uma coluna de no máximo --note-width.
	 */
	.text {
		flex: 1;
		min-height: 0;
		width: 100%;
		padding: var(--space-6) max(var(--space-6), calc((100% - var(--note-width)) / 2))
			var(--space-12);
		border: none;
		background: transparent;
		color: var(--color-note-text);
		font-family: var(--font-note);
		font-size: var(--note-size);
		line-height: var(--note-line-height);
		resize: none;
	}

	/* A área de escrita é o foco principal da tela: o cursor piscando já indica o foco */
	.text:focus-visible {
		outline: none;
	}

	.text::placeholder {
		color: var(--color-text-secondary);
	}

	.footer {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-4);
		padding: var(--space-2) var(--space-6) var(--space-3);
		font-size: var(--text-sm);
		color: var(--color-text-secondary);
	}

	.edited-mobile {
		display: none;
	}

	/* Sem teclado físico (toque), a dica de atalho não faz sentido */
	@media (hover: none) {
		.shortcut {
			display: none;
		}
	}

	@media (max-width: 767px) {
		.toolbar {
			padding: var(--space-2) var(--space-2) var(--space-2) var(--space-1);
		}

		/* No celular o "‹ Lixeira" já diz onde a nota está, e falta espaço para os dois botões */
		.badge {
			display: none;
		}

		.back {
			display: inline-flex;
			align-items: center;
			gap: var(--space-1);
			min-height: var(--touch-target);
			padding: 0 var(--space-2);
			border-radius: var(--radius);
			color: var(--color-accent-text);
			font-weight: var(--weight-medium);
			text-decoration: none;
		}

		.edited,
		.shortcut {
			display: none;
		}

		.edited-mobile {
			display: inline;
		}

		.draft {
			margin: 0 var(--space-4);
		}

		.text {
			padding: var(--space-4) var(--space-4) var(--space-10);
		}

		.footer {
			padding: var(--space-2) var(--space-4) var(--space-3);
		}
	}
</style>
