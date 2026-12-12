<script lang="ts">
	import ChevronLeft from '@lucide/svelte/icons/chevron-left';
	import RotateCcw from '@lucide/svelte/icons/rotate-ccw';
	import Trash from '@lucide/svelte/icons/trash';
	import { resolve } from '$app/paths';
	import { formatFullDate, formatNumber, formatRelativeTime, pluralForm } from '#lib/format.js';
	import { countWords, MAX_NOTE_LENGTH, type Note } from '#lib/notes.js';
	import { m } from '#lib/paraglide/messages.js';
	import { getLocale } from '#lib/paraglide/runtime.js';
	import Button from './Button.svelte';
	import StatusIndicator, { type SaveStatus } from './StatusIndicator.svelte';

	type Props = {
		note: Note;
		/** Na lixeira o texto é só leitura e o botão principal é "Restaurar" */
		inTrash?: boolean;
	};

	let { note, inTrash = false }: Props = $props();

	const locale = getLocale();

	// Texto em edição: começa igual ao da nota e muda conforme a pessoa digita.
	// Um $derived com `let` aceita novos valores (Svelte 5.25+) e volta ao texto
	// da nota sozinho quando a nota muda (troca de nota).
	let content = $derived(note.content);

	const status: SaveStatus = $derived(content === note.content ? 'saved' : 'unsaved');
	const words = $derived(countWords(content));
	const wordCount = $derived(
		pluralForm(words, locale) === 'one'
			? m.word_count_one({ count: formatNumber(words, locale) })
			: m.word_count_other({ count: formatNumber(words, locale) })
	);
	const edited = $derived(m.editor_edited({ time: formatRelativeTime(note.updatedAt, locale) }));

	// ⌘S no Mac e no iPad/iPhone; Ctrl+S nos demais
	const shortcut = /Mac|iPhone|iPad/.test(navigator.userAgent) ? '⌘S' : 'Ctrl+S';
</script>

<div class="editor">
	<header class="toolbar">
		<a class="back" href={inTrash ? resolve('/(app)/trash') : resolve('/(app)')}>
			<ChevronLeft size={20} />
			{inTrash ? m.trash_title() : m.notes_title()}
		</a>

		<p class="edited" title={formatFullDate(note.updatedAt, locale)}>{edited}</p>

		<div class="actions">
			{#if inTrash}
				<span class="badge">{m.editor_in_trash()}</span>
				<Button variant="primary">
					<RotateCcw size={16} />
					{m.editor_restore()}
				</Button>
			{:else}
				<StatusIndicator {status} />
				<Button variant="primary">{m.editor_save()}</Button>
				<Button
					variant="ghost"
					iconOnly
					aria-label={m.editor_move_to_trash()}
					title={m.editor_move_to_trash()}
				>
					<Trash size={18} />
				</Button>
			{/if}
		</div>
	</header>

	<!-- {#key}: ao trocar de nota, recria só o textarea (a rolagem volta ao topo) -->
	{#key note.id}
		<textarea
			class="text"
			bind:value={content}
			readonly={inTrash}
			maxlength={MAX_NOTE_LENGTH}
			aria-label={m.editor_label()}
			placeholder={m.editor_placeholder()}></textarea>
	{/key}

	<footer class="footer">
		<span>{wordCount}</span>
		<span class="edited-mobile">{edited}</span>
		{#if !inTrash}
			<span class="shortcut">{m.editor_shortcut({ shortcut })}</span>
		{/if}
	</footer>
</div>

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

		.text {
			padding: var(--space-4) var(--space-4) var(--space-10);
		}

		.footer {
			padding: var(--space-2) var(--space-4) var(--space-3);
		}
	}
</style>
