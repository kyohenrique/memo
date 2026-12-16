<script lang="ts">
	import { AlertDialog } from 'bits-ui';
	import type { ClientError } from '#lib/api-client.js';
	import { errorMessage } from '#lib/error-messages.js';
	import { m } from '#lib/paraglide/messages.js';
	import Button from './Button.svelte';

	type Props = {
		open?: boolean;
		title: string;
		text: string;
		/** Texto do botão que confirma */
		confirmLabel: string;
		/** Cor desse botão: vermelho (padrão) quando a ação não tem volta */
		variant?: 'danger' | 'primary';
		/** Texto desse botão enquanto a ação roda */
		busyLabel: string;
		/** A ação. Devolve o erro para mostrar aqui, ou `null` se deu certo (a janela fecha). */
		onConfirm: () => Promise<ClientError | null>;
	};

	let {
		open = $bindable(false),
		title,
		text,
		confirmLabel,
		variant = 'danger',
		busyLabel,
		onConfirm
	}: Props = $props();

	let error = $state<ClientError | null>(null);
	let busy = $state(false);

	// Ao abrir, o Bits UI põe o foco na própria janela, e não no botão que apaga: um Enter
	// digitado sem querer não confirma nada. Aqui só sai o erro da vez anterior.
	function handleOpenAutoFocus() {
		error = null;
	}

	// Durante a ação, o Esc não fecha a janela: ela mostra o resultado
	function handleEscapeKeydown(event: KeyboardEvent) {
		if (busy) event.preventDefault();
	}

	async function confirm() {
		if (busy) return;
		busy = true;
		error = null;
		const result = await onConfirm();
		busy = false;
		if (result) error = result;
		else open = false;
	}
</script>

<!-- AlertDialog: janela que exige uma resposta (não fecha ao clicar fora) -->
<AlertDialog.Root bind:open>
	<AlertDialog.Portal>
		<AlertDialog.Overlay>
			{#snippet child({ props })}
				<div {...props} class="overlay"></div>
			{/snippet}
		</AlertDialog.Overlay>

		<AlertDialog.Content
			onOpenAutoFocus={handleOpenAutoFocus}
			onEscapeKeydown={handleEscapeKeydown}
		>
			{#snippet child({ props })}
				<div {...props} class="dialog">
					<AlertDialog.Title>
						{#snippet child({ props: titleProps })}
							<h2 {...titleProps} class="title">{title}</h2>
						{/snippet}
					</AlertDialog.Title>
					<AlertDialog.Description>
						{#snippet child({ props: descriptionProps })}
							<p {...descriptionProps} class="description">{text}</p>
						{/snippet}
					</AlertDialog.Description>

					{#if error}
						<p class="error" role="alert">{errorMessage(error)}</p>
					{/if}

					<div class="actions">
						<AlertDialog.Cancel>
							{#snippet child({ props: cancelProps })}
								<Button variant="secondary" {...cancelProps} disabled={busy}>
									{m.dialog_cancel()}
								</Button>
							{/snippet}
						</AlertDialog.Cancel>
						<!-- O Action do Bits UI não fecha a janela sozinho: ela fecha quando a ação dá certo -->
						<AlertDialog.Action>
							{#snippet child({ props: actionProps })}
								<Button {variant} {...actionProps} disabled={busy} onclick={confirm}>
									{busy ? busyLabel : confirmLabel}
								</Button>
							{/snippet}
						</AlertDialog.Action>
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
		width: min(420px, calc(100% - var(--space-8)));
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

	.error {
		font-size: var(--text-sm);
		color: var(--color-danger-text);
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
