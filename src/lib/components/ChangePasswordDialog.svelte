<script lang="ts">
	import { AlertDialog } from 'bits-ui';
	import type { ClientError } from '#lib/api-client.js';
	import { getApp } from '#lib/app-state.svelte.js';
	import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from '#lib/auth.js';
	import { errorMessage } from '#lib/error-messages.js';
	import { m } from '#lib/paraglide/messages.js';
	import Button from './Button.svelte';
	import TextField from './TextField.svelte';

	let { open = $bindable(false) }: { open?: boolean } = $props();

	const app = getApp();

	let currentInput = $state<HTMLInputElement>();
	let newInput = $state<HTMLInputElement>();
	let error = $state<ClientError | null>(null);
	let submitting = $state(false);

	// Ao abrir: sem o erro da vez anterior, e o foco na senha atual. Os campos são recriados
	// vazios a cada vez que a janela abre.
	function handleOpenAutoFocus(event: Event) {
		event.preventDefault();
		error = null;
		currentInput?.focus();
	}

	// Durante o envio, o Esc não fecha a janela: ela mostra o resultado
	function handleEscapeKeydown(event: KeyboardEvent) {
		if (submitting) event.preventDefault();
	}

	async function handleSubmit(event: SubmitEvent & { currentTarget: HTMLFormElement }) {
		event.preventDefault();
		if (submitting) return;
		submitting = true;
		error = null;

		const data = new FormData(event.currentTarget);
		const field = (name: string) => {
			const value = data.get(name);
			return typeof value === 'string' ? value : '';
		};
		const result = await app.changePassword(field('currentPassword'), field('newPassword'));
		submitting = false;
		if (!result) {
			open = false;
			return;
		}

		error = result;
		// O campo com problema fica com o texto selecionado, pronto para digitar de novo
		const input =
			result.code === 'WRONG_PASSWORD'
				? currentInput
				: result.fields?.newPassword
					? newInput
					: undefined;
		input?.focus();
		input?.select();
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
					<form class="form" onsubmit={handleSubmit}>
						<AlertDialog.Title>
							{#snippet child({ props: titleProps })}
								<h2 {...titleProps} class="title">{m.password_dialog_title()}</h2>
							{/snippet}
						</AlertDialog.Title>
						<AlertDialog.Description>
							{#snippet child({ props: descriptionProps })}
								<p {...descriptionProps} class="description">{m.password_dialog_text()}</p>
							{/snippet}
						</AlertDialog.Description>

						<!-- O e-mail, escondido: diz ao gerenciador de senhas de qual conta é a senha nova -->
						<input
							type="email"
							name="username"
							autocomplete="username"
							value={app.user.email}
							readonly
							hidden
						/>
						<TextField
							bind:ref={currentInput}
							label={m.password_dialog_current()}
							type="password"
							name="currentPassword"
							autocomplete="current-password"
							maxlength={PASSWORD_MAX_LENGTH}
							required
						/>
						<TextField
							bind:ref={newInput}
							label={m.password_dialog_new()}
							hint={m.auth_password_hint()}
							type="password"
							name="newPassword"
							autocomplete="new-password"
							minlength={PASSWORD_MIN_LENGTH}
							maxlength={PASSWORD_MAX_LENGTH}
							required
						/>
						{#if error}
							<p class="error" role="alert">{errorMessage(error)}</p>
						{/if}

						<div class="actions">
							<AlertDialog.Cancel>
								{#snippet child({ props: cancelProps })}
									<Button variant="secondary" {...cancelProps} disabled={submitting}>
										{m.dialog_cancel()}
									</Button>
								{/snippet}
							</AlertDialog.Cancel>
							<AlertDialog.Action>
								{#snippet child({ props: actionProps })}
									<Button variant="primary" {...actionProps} type="submit" disabled={submitting}>
										{submitting ? m.password_dialog_saving() : m.password_dialog_confirm()}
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
