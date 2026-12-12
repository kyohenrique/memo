<script lang="ts">
	import type { SaveStatus } from '#lib/note-editor.svelte.js';
	import { m } from '#lib/paraglide/messages.js';

	let { status }: { status: SaveStatus } = $props();

	const LABELS: Record<SaveStatus, () => string> = {
		unsaved: m.status_unsaved,
		saving: m.status_saving,
		saved: m.status_saved
	};
</script>

<!-- role="status": leitores de tela anunciam a mudança sem tirar o foco do texto -->
<p class="status" role="status">
	<span class={['dot', status]} aria-hidden="true"></span>
	{LABELS[status]()}
</p>

<style>
	.status {
		display: inline-flex;
		align-items: center;
		gap: var(--space-2);
		font-size: var(--text-sm);
		color: var(--color-text-secondary);
		white-space: nowrap;
	}

	.dot {
		width: var(--space-2);
		height: var(--space-2);
		border-radius: 50%;
		/* A cor do ponto muda devagar entre um estado e outro */
		transition: background-color 200ms ease;
	}

	.unsaved {
		background: var(--color-unsaved);
	}

	/* Salvando: o ponto roxo pulsa */
	.saving {
		background: var(--color-accent);
		animation: pulse 1s ease-in-out infinite;
	}

	.saved {
		background: var(--color-saved);
	}

	@keyframes pulse {
		50% {
			opacity: 0.35;
			transform: scale(0.75);
		}
	}
</style>
