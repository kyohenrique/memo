<script lang="ts">
	import type { HTMLInputAttributes } from 'svelte/elements';

	type Props = HTMLInputAttributes & {
		label: string;
		hint?: string;
		/** O elemento <input>, para quem usa o campo poder dar foco nele */
		ref?: HTMLInputElement;
	};

	let { label, hint, ref = $bindable(), ...rest }: Props = $props();

	// id único e estável (igual no servidor e no navegador) para ligar label, campo e dica
	const id = $props.id();
</script>

<div class="field">
	<label for={id}>{label}</label>
	<input bind:this={ref} {id} aria-describedby={hint ? `${id}-hint` : undefined} {...rest} />
	{#if hint}
		<p id="{id}-hint" class="hint">{hint}</p>
	{/if}
</div>

<style>
	.field {
		display: flex;
		flex-direction: column;
		gap: var(--space-2);
	}

	label {
		font-size: var(--text-sm);
		font-weight: var(--weight-medium);
	}

	input {
		min-height: var(--touch-target);
		padding: 0 var(--space-3);
		border: 1px solid var(--color-border);
		border-radius: var(--radius);
		background: var(--color-bg);
		font-size: var(--text-md);
	}

	.hint {
		font-size: var(--text-sm);
		color: var(--color-text-secondary);
	}

	/* No celular, menos de 16px faz o iOS dar zoom ao tocar no campo */
	@media (max-width: 767px) {
		input {
			font-size: 16px;
		}
	}
</style>
