<script lang="ts">
	// Página provisória: confirma que o Paraglide funciona. Será substituída pelas telas reais.
	import { m } from '#lib/paraglide/messages.js';
	import { getLocale, locales, setLocale, type Locale } from '#lib/paraglide/runtime.js';

	// Nome de cada idioma escrito nele mesmo ("English", "Português")
	const languageNames: Record<Locale, () => string> = {
		en: m.language_en,
		pt: m.language_pt
	};
</script>

<main>
	<h1>{m.app_name()}</h1>
	<p>{m.home_tagline()}</p>

	<nav aria-label={m.language_label()}>
		{#each locales as locale (locale)}
			<button
				type="button"
				lang={locale}
				aria-pressed={getLocale() === locale}
				onclick={() => setLocale(locale)}
			>
				{languageNames[locale]()}
			</button>
		{/each}
	</nav>
</main>

<style>
	main {
		font-family: system-ui, sans-serif;
		max-width: 480px;
		margin: 64px auto;
		padding: 0 16px;
	}

	nav {
		display: flex;
		gap: 8px;
	}

	button {
		min-height: 44px;
		padding: 0 16px;
		cursor: pointer;
	}

	button[aria-pressed='true'] {
		font-weight: 600;
	}
</style>
