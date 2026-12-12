<script lang="ts">
	import Monitor from '@lucide/svelte/icons/monitor';
	import Moon from '@lucide/svelte/icons/moon';
	import Sun from '@lucide/svelte/icons/sun';
	import { prefersReducedMotion } from 'svelte/motion';
	import { m } from '#lib/paraglide/messages.js';
	import { applyThemePreference, readThemePreference, type ThemePreference } from '#lib/theme.js';
	import Button from './Button.svelte';

	// Cada clique passa para o próximo: sistema → claro → escuro → sistema
	const NEXT: Record<ThemePreference, ThemePreference> = {
		system: 'light',
		light: 'dark',
		dark: 'system'
	};

	const NAMES: Record<ThemePreference, () => string> = {
		system: m.theme_system,
		light: m.theme_light,
		dark: m.theme_dark
	};

	let preference = $state<ThemePreference>(readThemePreference());
	const label = $derived(m.theme_label({ theme: NAMES[preference]() }));

	function cycleTheme() {
		preference = NEXT[preference];
		const apply = () => applyThemePreference(preference);
		// View Transitions: o navegador tira uma "foto" da tela e funde as cores antigas nas novas
		if (document.startViewTransition && !prefersReducedMotion.current) {
			document.startViewTransition(apply);
		} else {
			apply();
		}
	}
</script>

<Button variant="ghost" iconOnly onclick={cycleTheme} aria-label={label} title={label}>
	{#if preference === 'light'}
		<Sun size={18} />
	{:else if preference === 'dark'}
		<Moon size={18} />
	{:else}
		<Monitor size={18} />
	{/if}
</Button>
