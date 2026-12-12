<script lang="ts">
	import Languages from '@lucide/svelte/icons/languages';
	import { m } from '#lib/paraglide/messages.js';
	import { getLocale, isLocale, locales, setLocale, type Locale } from '#lib/paraglide/runtime.js';

	// Cada idioma aparece escrito nele mesmo ("English", "Português")
	const languageNames: Record<Locale, () => string> = {
		en: m.language_en,
		pt: m.language_pt
	};

	type Props = {
		/** Roda antes de recarregar a página (na área logada: salvar a nota aberta) */
		beforeChange?: () => Promise<unknown>;
	};

	let { beforeChange }: Props = $props();

	const currentLocale = getLocale();

	async function handleChange(event: Event & { currentTarget: HTMLSelectElement }) {
		const value = event.currentTarget.value;
		if (!isLocale(value)) return;
		await beforeChange?.();
		// Grava a escolha no cookie e recarrega a página no novo idioma
		await setLocale(value);
	}
</script>

<div class="language">
	<Languages size={16} />
	<select value={currentLocale} onchange={handleChange} aria-label={m.language_label()}>
		{#each locales as locale (locale)}
			<option value={locale} lang={locale}>{languageNames[locale]()}</option>
		{/each}
	</select>
</div>

<style>
	.language {
		position: relative;
		display: inline-flex;
		align-items: center;
		color: var(--color-text-secondary);
	}

	.language :global(svg) {
		position: absolute;
		left: var(--space-3);
		pointer-events: none;
	}

	select {
		min-height: var(--touch-target);
		padding: 0 var(--space-2) 0 var(--space-8);
		border: 1px solid transparent;
		border-radius: var(--radius);
		background: transparent;
		color: var(--color-text-secondary);
		font-size: var(--text-sm);
		cursor: pointer;
	}

	select:hover {
		background: var(--color-hover);
		color: var(--color-text);
	}

	@media (max-width: 767px) {
		select {
			font-size: 16px;
		}
	}
</style>
