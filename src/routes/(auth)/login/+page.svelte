<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import Button from '#lib/components/Button.svelte';
	import TextField from '#lib/components/TextField.svelte';
	import { m } from '#lib/paraglide/messages.js';

	// Ainda sem backend: enviar o formulário só abre o app.
	async function handleSubmit(event: SubmitEvent) {
		event.preventDefault();
		await goto(resolve('/(app)'));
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
		required
	/>
	<Button type="submit" variant="primary" fullWidth>{m.auth_login_button()}</Button>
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

	.switch {
		font-size: var(--text-sm);
		color: var(--color-text-secondary);
		text-align: center;
	}
</style>
