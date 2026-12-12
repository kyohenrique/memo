<script lang="ts">
	import type { HTMLButtonAttributes } from 'svelte/elements';

	type Props = HTMLButtonAttributes & {
		variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
		/** Botão quadrado só com ícone: sempre passar aria-label */
		iconOnly?: boolean;
		fullWidth?: boolean;
	};

	let {
		variant = 'secondary',
		iconOnly = false,
		fullWidth = false,
		type = 'button',
		class: className,
		children,
		...rest
	}: Props = $props();
</script>

<button
	{type}
	class={['button', variant, { 'icon-only': iconOnly, 'full-width': fullWidth }, className]}
	{...rest}
>
	{@render children?.()}
</button>

<style>
	.button {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: var(--space-2);
		min-height: var(--touch-target);
		padding: 0 var(--space-4);
		border: 1px solid transparent;
		border-radius: var(--radius);
		font-size: var(--text-md);
		font-weight: var(--weight-medium);
		line-height: 1;
		white-space: nowrap;
		cursor: pointer;
	}

	.button:disabled {
		cursor: not-allowed;
		opacity: 0.6;
	}

	.primary {
		background: var(--color-accent);
		color: var(--color-on-accent);
	}

	.primary:hover:not(:disabled) {
		background: var(--color-accent-hover);
	}

	.secondary {
		background: var(--color-bg);
		border-color: var(--color-border);
		color: var(--color-text);
	}

	.secondary:hover:not(:disabled) {
		background: var(--color-hover);
	}

	.ghost {
		background: transparent;
		color: var(--color-text-secondary);
	}

	.ghost:hover:not(:disabled) {
		background: var(--color-hover);
		color: var(--color-text);
	}

	.danger {
		background: var(--color-danger);
		color: var(--color-on-accent);
	}

	.danger:hover:not(:disabled) {
		background: var(--color-danger-hover);
	}

	.icon-only {
		width: var(--touch-target);
		padding: 0;
	}

	.full-width {
		width: 100%;
	}
</style>
