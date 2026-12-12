<script module lang="ts">
	export type SaveStatus = 'unsaved' | 'saving' | 'saved';
</script>

<script lang="ts">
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
	}

	.unsaved {
		background: var(--color-unsaved);
	}

	.saving {
		background: var(--color-accent);
	}

	.saved {
		background: var(--color-saved);
	}
</style>
