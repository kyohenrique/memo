<script lang="ts">
	import { AlertDialog } from 'bits-ui';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { m } from '#lib/paraglide/messages.js';
	import Button from './Button.svelte';
	import TextField from './TextField.svelte';

	let { open = $bindable(false) }: { open?: boolean } = $props();

	let passwordInput = $state<HTMLInputElement>();

	// Ao abrir, o foco vai direto para o campo de senha (o primeiro passo da pessoa)
	function focusPassword(event: Event) {
		event.preventDefault();
		passwordInput?.focus();
	}

	// Ainda sem backend: confirmar só fecha a janela e volta para o login.
	// O campo de senha é recriado vazio a cada vez que a janela abre.
	async function handleSubmit(event: SubmitEvent) {
		event.preventDefault();
		open = false;
		await goto(resolve('/(auth)/login'));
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

		<AlertDialog.Content onOpenAutoFocus={focusPassword}>
			{#snippet child({ props })}
				<div {...props} class="dialog">
					<form class="form" onsubmit={handleSubmit}>
						<AlertDialog.Title>
							{#snippet child({ props: titleProps })}
								<h2 {...titleProps} class="title">{m.delete_dialog_title()}</h2>
							{/snippet}
						</AlertDialog.Title>
						<AlertDialog.Description>
							{#snippet child({ props: descriptionProps })}
								<p {...descriptionProps} class="description">{m.delete_dialog_text()}</p>
							{/snippet}
						</AlertDialog.Description>

						<TextField
							bind:ref={passwordInput}
							label={m.delete_dialog_password()}
							type="password"
							name="password"
							autocomplete="current-password"
							required
						/>

						<div class="actions">
							<AlertDialog.Cancel>
								{#snippet child({ props: cancelProps })}
									<Button variant="secondary" {...cancelProps}>{m.dialog_cancel()}</Button>
								{/snippet}
							</AlertDialog.Cancel>
							<AlertDialog.Action>
								{#snippet child({ props: actionProps })}
									<Button variant="danger" {...actionProps} type="submit">
										{m.delete_dialog_confirm()}
									</Button>
								{/snippet}
							</AlertDialog.Action>
						</div>
					</form>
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

	.form {
		display: flex;
		flex-direction: column;
		gap: var(--space-4);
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
