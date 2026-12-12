<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { apiRequest, type ClientError } from '#lib/api-client.js';
	import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from '#lib/auth.js';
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
		const result = await apiRequest(resolve('/api/auth/signup'), 'POST', {
			email: form.get('email'),
			password: form.get('password')
		});

		if (result.ok) {
			// Conta criada e sessão já aberta pelo servidor
			await goto(resolve('/(app)'), { invalidateAll: true });
			return;
		}
		error = result.error;
		submitting = false;
	}
</script>

<svelte:head>
	<title>{m.auth_signup_title()} · {m.app_name()}</title>
</svelte:head>

<h1 class="title">{m.auth_signup_title()}</h1>

<form class="form" onsubmit={handleSubmit}>
	<TextField label={m.auth_email_label()} type="email" name="email" autocomplete="email" required />
	<TextField
		label={m.auth_password_label()}
		hint={m.auth_password_hint()}
		type="password"
		name="password"
		autocomplete="new-password"
		minlength={PASSWORD_MIN_LENGTH}
		maxlength={PASSWORD_MAX_LENGTH}
		required
	/>
	{#if error}
		<p class="error" role="alert">{errorMessage(error)}</p>
	{/if}
	<Button type="submit" variant="primary" fullWidth disabled={submitting}>
		{m.auth_signup_button()}
	</Button>
</form>

<p class="switch">
	{m.auth_have_account()}
	<a href={resolve('/(auth)/login')}>{m.auth_go_login()}</a>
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
