<script lang="ts">
	import X from '@lucide/svelte/icons/x';
	import { prefersReducedMotion } from 'svelte/motion';
	import { fly } from 'svelte/transition';
	import { m } from '#lib/paraglide/messages.js';
	import type { Toasts } from '#lib/toasts.svelte.js';

	let { toasts }: { toasts: Toasts } = $props();

	const duration = $derived(prefersReducedMotion.current ? 0 : 200);
</script>

<!-- Região "viva": leitores de tela anunciam cada aviso novo sem tirar o foco do lugar -->
<div class="region" role="status" aria-live="polite">
	{#if toasts.current}
		{@const toast = toasts.current}
		{#key toast.id}
			<!-- |global: a animação também roda quando o aviso some porque o {#if} acima mudou -->
			<div
				class="toast"
				role="group"
				transition:fly|global={{ y: 16, duration }}
				onmouseenter={() => toasts.pause()}
				onmouseleave={() => toasts.resume()}
				onfocusin={() => toasts.pause()}
				onfocusout={() => toasts.resume()}
			>
				<span class={['message', toast.tone]}>{toast.message}</span>
				{#if toast.action}
					<button
						class="action"
						onclick={() => {
							toast.action?.run();
							toasts.dismiss();
						}}
					>
						{toast.action.label}
					</button>
				{/if}
				<button class="close" aria-label={m.toast_dismiss()} onclick={() => toasts.dismiss()}>
					<X size={16} />
				</button>
			</div>
		{/key}
	{/if}
</div>

<style>
	.region {
		position: fixed;
		bottom: max(var(--space-6), env(safe-area-inset-bottom));
		left: 50%;
		z-index: 40;
		width: max-content;
		max-width: calc(100% - var(--space-8));
		transform: translateX(-50%);
	}

	.toast {
		display: flex;
		align-items: center;
		gap: var(--space-1);
		padding: var(--space-1) var(--space-1) var(--space-1) var(--space-4);
		border: 1px solid var(--color-border);
		border-radius: var(--radius);
		background: var(--color-surface);
		box-shadow: var(--shadow-popover);
	}

	.message {
		padding-right: var(--space-2);
	}

	.message.error {
		color: var(--color-danger-text);
	}

	.action,
	.close {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		min-width: var(--touch-target);
		min-height: var(--touch-target);
		border: none;
		border-radius: var(--radius);
		background: transparent;
		cursor: pointer;
	}

	.action {
		padding: 0 var(--space-3);
		color: var(--color-accent-text);
		font-weight: var(--weight-semibold);
	}

	.close {
		color: var(--color-text-secondary);
	}

	.action:hover,
	.close:hover {
		background: var(--color-hover);
	}
</style>
