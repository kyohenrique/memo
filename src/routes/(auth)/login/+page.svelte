<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { apiRequest, type ClientError } from '#lib/api-client.js';
	import { PASSWORD_MAX_LENGTH } from '#lib/auth.js';
	import Button from '#lib/components/Button.svelte';
	import TextField from '#lib/components/TextField.svelte';
	import { errorMessage } from '#lib/error-messages.js';
	import { m } from '#lib/paraglide/messages.js';

	let error = $state<ClientError | null>(null);
	let submitting = $state(false);

	async function handleSubmit(event: SubmitEvent & { currentTarget: HTMLFormElement }) {
		event.preventDefault();
		if (submitting) return;
		submitting = true;
		error = null;

		const form = new FormData(event.currentTarget);
		const result = await apiRequest(resolve('/api/auth/login'), 'POST', {
			email: form.get('email'),
			password: form.get('password')
		});

		if (result.ok) {
			// O servidor já gravou o cookie da sessão: é só abrir o app
			await goto(resolve('/(app)'), { invalidateAll: true });
			return;
		}
		error = result.error;
		submitting = false;
	}
</script>

<svelte:head>
	<title>{m.auth_login_title()} · {m.app_name()}</title>
</svelte:head>

<h1 class="title">{m.auth_login_title()}</h1>

<form class="form" onsubmit={handleSubmit}>
	<TextField label={m.auth_email_label()} type="email" name="email" autocomplete="email" required />
	<TextField
		label={m.auth_password_label()}
		type="password"
		name="password"
		autocomplete="current-password"
		maxlength={PASSWORD_MAX_LENGTH}
		required
	/>
	{#if error}
		<p class="error" role="alert">{errorMessage(error)}</p>
	{/if}
	<Button type="submit" variant="primary" fullWidth disabled={submitting}>
		{m.auth_login_button()}
	</Button>
</form>

<p class="switch">
	{m.auth_no_account()}
	<a href={resolve('/(auth)/signup')}>{m.auth_go_signup()}</a>
</p>

<style>
	.title {
		font-size: var(--text-lg);
		font-weight: var(--weight-semibold);
		text-align: center;
	}

	.form {
		display: flex;
		flex-direction: column;
		gap: var(--space-4);
	}

	.error {
		font-size: var(--text-sm);
		color: var(--color-danger-text);
	}

	.switch {
		font-size: var(--text-sm);
		color: var(--color-text-secondary);
		text-align: center;
	}
</style>
