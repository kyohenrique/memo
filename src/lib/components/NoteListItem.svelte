<script lang="ts">
	import { resolve } from '$app/paths';
	import { formatFullDate, formatListDate } from '#lib/format.js';
	import type { NoteSummary } from '#lib/notes.js';
	import { m } from '#lib/paraglide/messages.js';
	import { getLocale } from '#lib/paraglide/runtime.js';

	type Props = {
		note: NoteSummary;
		/** Data mostrada na lista (última edição, ou quando foi para a lixeira) */
		date: Date;
		inTrash: boolean;
		selected: boolean;
	};

	let { note, date, inTrash, selected }: Props = $props();

	const locale = getLocale();
</script>

<a
	class={['item', { selected }]}
	href={inTrash
		? resolve('/(app)/trash/[id]', { id: note.id })
		: resolve('/(app)/notes/[id]', { id: note.id })}
	aria-current={selected ? 'page' : undefined}
>
	<span class="row">
		<span class={['title', { untitled: !note.title }]}>{note.title || m.note_untitled()}</span>
		<time class="date" datetime={date.toISOString()} title={formatFullDate(date, locale)}>
			{formatListDate(date, locale)}
		</time>
	</span>
	{#if note.preview}
		<span class="preview">{note.preview}</span>
	{/if}
</a>

<style>
	.item {
		display: flex;
		flex-direction: column;
		gap: var(--space-1);
		padding: var(--space-3);
		border-radius: var(--radius);
		color: var(--color-text);
		text-decoration: none;
	}

	.item:hover {
		background: var(--color-hover);
	}

	.item.selected {
		background: var(--color-selected);
	}

	.row {
		display: flex;
		align-items: baseline;
		gap: var(--space-2);
	}

	.title,
	.preview {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.title {
		flex: 1;
		min-width: 0;
		font-weight: var(--weight-medium);
	}

	.title.untitled {
		color: var(--color-text-secondary);
	}

	.date {
		flex-shrink: 0;
		font-size: var(--text-sm);
		color: var(--color-text-secondary);
	}

	.preview {
		font-size: var(--text-sm);
		color: var(--color-text-secondary);
	}
</style>
