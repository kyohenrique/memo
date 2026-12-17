<script lang="ts">
	import Monitor from '@lucide/svelte/icons/monitor';
	import Smartphone from '@lucide/svelte/icons/smartphone';
	import { Dialog } from 'bits-ui';
	import { prefersReducedMotion } from 'svelte/motion';
	import { slide } from 'svelte/transition';
	import type { ClientError } from '#lib/api-client.js';
	import { getApp } from '#lib/app-state.svelte.js';
	import { SESSION_ACTIVITY_INTERVAL_MS, type DeviceSession } from '#lib/auth.js';
	import { errorMessage } from '#lib/error-messages.js';
	import {
		formatDate,
		formatFullDate,
		formatNumber,
		formatRelativeTime,
		pluralForm
	} from '#lib/format.js';
	import { m } from '#lib/paraglide/messages.js';
	import { getLocale } from '#lib/paraglide/runtime.js';
	import { endDeviceSession, endOtherSessions, fetchDeviceSessions } from '#lib/sessions-api.js';
	import Button from './Button.svelte';

	let { open = $bindable(false) }: { open?: boolean } = $props();

	const app = getApp();
	const locale = getLocale();
	const duration = $derived(prefersReducedMotion.current ? 0 : 200);

	let dialog = $state<HTMLElement>();
	/** `null` enquanto carrega */
	let devices = $state<DeviceSession[] | null>(null);
	let loadError = $state<ClientError | null>(null);
	let actionError = $state<ClientError | null>(null);
	/** Resultado da última ação, lido também por leitores de tela */
	let status = $state('');
	/** O aparelho sendo encerrado, `'others'` (todos os outros) ou `null` */
	let busy = $state<string | null>(null);
	let loadId = 0;

	const others = $derived(devices?.filter((device) => !device.current) ?? []);

	async function load() {
		const id = ++loadId;
		devices = null;
		loadError = null;
		actionError = null;
		status = '';
		const result = await fetchDeviceSessions();
		// Uma carga mais nova já começou (a janela foi fechada e aberta de novo)
		if (id !== loadId) return;
		if (result.ok) devices = result.data;
		else handleError(result.error, (error) => (loadError = error));
	}

	/** Sessão vencida vai para o login (reportError); outros erros ficam na janela */
	function handleError(error: ClientError, show: (error: ClientError) => void) {
		if (error.code === 'UNAUTHORIZED') app.reportError(error);
		else show(error);
	}

	function deviceName(device: DeviceSession): string {
		const browser = device.browser ?? m.devices_unknown_browser();
		return device.os ? m.devices_browser_on_os({ browser, os: device.os }) : browser;
	}

	// O último uso é gravado no máximo uma vez por hora: abaixo disso, "na última hora"
	function activity(device: DeviceSession): string {
		if (device.current) return m.devices_active_now();
		if (Date.now() - device.lastUsedAt.getTime() < SESSION_ACTIVITY_INTERVAL_MS) {
			return m.devices_active_recently();
		}
		const time = formatRelativeTime(device.lastUsedAt, locale, new Date(), 'always');
		return m.devices_active({ time });
	}

	// O foco vai para a janela, não para o primeiro "Encerrar": um Enter sem querer não
	// desconecta nada. Depois de encerrar, o botão some, e o foco volta para a janela.
	function focusDialog() {
		dialog?.focus();
	}

	// Ao abrir, a lista vem de novo do servidor: ela pode ter mudado em outro aparelho
	function handleOpenAutoFocus(event: Event) {
		event.preventDefault();
		focusDialog();
		void load();
	}

	// Durante uma ação, o Esc não fecha a janela: ela mostra o resultado
	function handleEscapeKeydown(event: KeyboardEvent) {
		if (busy) event.preventDefault();
	}

	async function end(device: DeviceSession) {
		if (busy) return;
		busy = device.id;
		actionError = null;
		status = '';
		const result = await endDeviceSession(device.id);
		busy = null;
		// 404: o aparelho já tinha saído (em outro lugar). Para a pessoa, dá no mesmo.
		if (!result.ok && result.error.code !== 'SESSION_NOT_FOUND') {
			handleError(result.error, (error) => (actionError = error));
			return;
		}
		devices = devices?.filter((item) => item.id !== device.id) ?? null;
		status = m.devices_ended({ device: deviceName(device) });
		focusDialog();
	}

	async function endOthers() {
		if (busy) return;
		busy = 'others';
		actionError = null;
		status = '';
		const result = await endOtherSessions();
		busy = null;
		if (!result.ok) {
			handleError(result.error, (error) => (actionError = error));
			return;
		}
		devices = devices?.filter((device) => device.current) ?? null;
		const { ended } = result.data;
		const count = formatNumber(ended, locale);
		status =
			ended === 0
				? m.devices_no_others()
				: pluralForm(ended, locale) === 'one'
					? m.devices_ended_others_one({ count })
					: m.devices_ended_others_other({ count });
		focusDialog();
	}
</script>

<Dialog.Root bind:open>
	<Dialog.Portal>
		<Dialog.Overlay>
			{#snippet child({ props })}
				<div {...props} class="overlay"></div>
			{/snippet}
		</Dialog.Overlay>

		<Dialog.Content onOpenAutoFocus={handleOpenAutoFocus} onEscapeKeydown={handleEscapeKeydown}>
			{#snippet child({ props })}
				<div {...props} bind:this={dialog} tabindex="-1" class="dialog">
					<Dialog.Title>
						{#snippet child({ props: titleProps })}
							<h2 {...titleProps} class="title">{m.devices_title()}</h2>
						{/snippet}
					</Dialog.Title>
					<Dialog.Description>
						{#snippet child({ props: descriptionProps })}
							<p {...descriptionProps} class="description">{m.devices_text()}</p>
						{/snippet}
					</Dialog.Description>

					{#if loadError}
						<p class="error" role="alert">{errorMessage(loadError)}</p>
						<div>
							<Button onclick={load}>{m.action_retry()}</Button>
						</div>
					{:else if !devices}
						<p class="secondary">{m.devices_loading()}</p>
					{:else}
						<ul class="list">
							{#each devices as device (device.id)}
								<!-- A linha encerrada encolhe até sumir; as de baixo sobem junto -->
								<li class="device" out:slide={{ duration }}>
									<span class="icon" aria-hidden="true">
										{#if device.mobile}
											<Smartphone size={20} />
										{:else}
											<Monitor size={20} />
										{/if}
									</span>
									<div class="info">
										<p class="name">
											{deviceName(device)}
											{#if device.current}
												<span class="badge">{m.devices_this_browser()}</span>
											{/if}
										</p>
										<p class="meta">
											{activity(device)} ·
											<span title={formatFullDate(device.createdAt, locale)}>
												{m.devices_signed_in({ date: formatDate(device.createdAt, locale) })}
											</span>
										</p>
									</div>
									{#if !device.current}
										<Button
											disabled={busy !== null}
											aria-label={m.devices_end_label({ device: deviceName(device) })}
											onclick={() => end(device)}
										>
											{busy === device.id ? m.devices_ending() : m.devices_end()}
										</Button>
									{/if}
								</li>
							{/each}
						</ul>
						{#if others.length === 0}
							<p class="secondary">{m.devices_no_others()}</p>
						{/if}
					{/if}

					<!-- Sempre na página: o leitor de tela anuncia quando o texto muda -->
					<p class="secondary status" role="status">{status}</p>
					{#if actionError}
						<p class="error" role="alert">{errorMessage(actionError)}</p>
					{/if}

					<div class="actions">
						{#if others.length > 0}
							<Button disabled={busy !== null} onclick={endOthers}>
								{busy === 'others' ? m.devices_ending() : m.devices_end_all()}
							</Button>
						{/if}
						<Dialog.Close>
							{#snippet child({ props: closeProps })}
								<Button variant="primary" {...closeProps} disabled={busy !== null}>
									{m.dialog_close()}
								</Button>
							{/snippet}
						</Dialog.Close>
					</div>
				</div>
			{/snippet}
		</Dialog.Content>
	</Dialog.Portal>
</Dialog.Root>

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
		width: min(480px, calc(100% - var(--space-8)));
		max-height: calc(100dvh - var(--space-8));
		overflow-y: auto;
		padding: var(--space-6);
		border: 1px solid var(--color-border);
		border-radius: var(--radius-card);
		background: var(--color-surface);
		box-shadow: var(--shadow-popover);
		transform: translate(-50%, -50%);
	}

	.dialog:focus {
		outline: none;
	}

	.title {
		font-size: var(--text-lg);
		font-weight: var(--weight-semibold);
	}

	.description,
	.secondary {
		color: var(--color-text-secondary);
	}

	.status:empty {
		display: none;
	}

	.list {
		display: flex;
		flex-direction: column;
		margin: 0;
		padding: 0;
		list-style: none;
		border: 1px solid var(--color-border);
		border-radius: var(--radius);
	}

	.device {
		display: flex;
		align-items: center;
		gap: var(--space-3);
		padding: var(--space-3);
	}

	.device + .device {
		border-top: 1px solid var(--color-border);
	}

	.icon {
		display: flex;
		flex-shrink: 0;
		color: var(--color-text-secondary);
	}

	.info {
		flex: 1;
		min-width: 0;
	}

	.name {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-2);
		font-weight: var(--weight-medium);
	}

	.badge {
		padding: 0 var(--space-2);
		border-radius: 999px;
		background: var(--color-selected);
		font-size: var(--text-sm);
		font-weight: var(--weight-regular);
		color: var(--color-text-secondary);
	}

	.meta {
		font-size: var(--text-sm);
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
