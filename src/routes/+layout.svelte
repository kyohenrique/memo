<script lang="ts">
	// Fontes servidas pelo próprio projeto (Fontsource), sem Google Fonts
	import '@fontsource-variable/inter';
	import '@fontsource-variable/literata';
	import '../app.css';
	import favicon from '#lib/assets/favicon.svg';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();
</script>

<svelte:head>
	<link rel="icon" href={favicon} />
</svelte:head>

{@render children()}
