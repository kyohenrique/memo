<script lang="ts">
	import { AlertDialog } from 'bits-ui';
	import { m } from '#lib/paraglide/messages.js';
	import Button from './Button.svelte';

	type Props = {
		open: boolean;
		/** Uma das escolhas está em andamento (os botões ficam desativados) */
		busy: boolean;
		onKeepMine: () => void;
		onLoadServer: () => void;
	};

	let { open, busy, onKeepMine, onLoadServer }: Props = $props();

	let dialog = $state<HTMLElement>();

	// A janela abre sozinha, às vezes enquanto a pessoa ainda digita. Se o foco fosse para
	// um botão, um Enter digitado sem querer escolheria por ela. O foco vai para a janela.
	function focusDialog(event: Event) {
		event.preventDefault();
		dialog?.focus();
	}
</script>

<!-- AlertDialog: exige uma resposta (não fecha ao clicar fora nem com Esc) -->
<AlertDialog.Root {open}>
	<AlertDialog.Portal>
		<AlertDialog.Overlay>
			{#snippet child({ props })}
				<div {...props} class="overlay"></div>
			{/snippet}
		</AlertDialog.Overlay>

		<AlertDialog.Content onOpenAutoFocus={focusDialog} escapeKeydownBehavior="ignore">
			{#snippet child({ props })}
				<div {...props} bind:this={dialog} tabindex="-1" class="dialog">
					<AlertDialog.Title>
						{#snippet child({ props: titleProps })}
							<h2 {...titleProps} class="title">{m.conflict_title()}</h2>
						{/snippet}
					</AlertDialog.Title>
					<AlertDialog.Description>
						{#snippet child({ props: descriptionProps })}
							<p {...descriptionProps} class="description">{m.conflict_text()}</p>
						{/snippet}
					</AlertDialog.Description>

					<div class="actions">
						<Button variant="secondary" disabled={busy} onclick={onLoadServer}>
							{m.conflict_load_server()}
						</Button>
						<Button variant="primary" disabled={busy} onclick={onKeepMine}>
							{m.conflict_keep_mine()}
						</Button>
					</div>
				</div>
			{/snippet}
		</AlertDialog.Content>
	</AlertDialog.Portal>
</AlertDialog.Root>

<style>
	.overlay {
		position: fixed;
		inset: 0;
		z-index: 50;
		background: var(--color-overlay);
	}

	.dialog {
		position: fixed;
		top: 50%;
		left: 50%;
		z-index: 51;
		display: flex;
		flex-direction: column;
		gap: var(--space-4);
		width: min(440px, calc(100% - var(--space-8)));
		max-height: calc(100dvh - var(--space-8));
		overflow-y: auto;
		padding: var(--space-6);
		border: 1px solid var(--color-border);
		border-radius: var(--radius-card);
		background: var(--color-surface);
		box-shadow: var(--shadow-popover);
		transform: translate(-50%, -50%);
	}

	.title {
		font-size: var(--text-lg);
		font-weight: var(--weight-semibold);
	}

	.description {
		color: var(--color-text-secondary);
	}

	.actions {
		display: flex;
		justify-content: flex-end;
		gap: var(--space-2);
		margin-top: var(--space-2);
	}

	@media (max-width: 767px) {
		.actions {
			flex-direction: column-reverse;
		}

		.actions :global(button) {
			width: 100%;
		}
	}
</style>
