<script lang="ts">
	import { page } from '$app/state';
	import ErrorState from '#lib/components/ErrorState.svelte';
</script>

<!-- Erro dentro da área logada (ex.: nota que não existe): aparece no lugar do editor -->
<ErrorState status={page.status} />
