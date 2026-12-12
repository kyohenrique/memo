<script lang="ts">
	import { page } from '$app/state';
	import ErrorState from '#lib/components/ErrorState.svelte';
</script>

<!-- Erro fora da área logada (ex.: endereço que não existe): página inteira -->
<main class="page">
	<ErrorState status={page.status} />
</main>

<style>
	.page {
		min-height: 100dvh;
		display: grid;
		place-items: center;
	}
</style>
