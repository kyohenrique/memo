<script lang="ts">
	import Ellipsis from '@lucide/svelte/icons/ellipsis';
	import UserX from '@lucide/svelte/icons/user-x';
	import { DropdownMenu } from 'bits-ui';
	import { m } from '#lib/paraglide/messages.js';
	import Button from './Button.svelte';
	import DeleteAccountDialog from './DeleteAccountDialog.svelte';

	let deleteDialogOpen = $state(false);
</script>

<!-- Bits UI cuida da acessibilidade do menu: teclado (setas, Esc), foco e atributos ARIA -->
<DropdownMenu.Root>
	<DropdownMenu.Trigger>
		{#snippet child({ props })}
			<Button
				variant="ghost"
				iconOnly
				aria-label={m.account_menu_label()}
				title={m.account_menu_label()}
				{...props}
			>
				<Ellipsis size={18} />
			</Button>
		{/snippet}
	</DropdownMenu.Trigger>

	<DropdownMenu.Portal>
		<DropdownMenu.Content side="top" align="end" sideOffset={4}>
			{#snippet child({ wrapperProps, props })}
				<!-- O wrapper é posicionado pelo Bits UI: não estilizar -->
				<div {...wrapperProps}>
					<div {...props} class="menu">
						<DropdownMenu.Item onSelect={() => (deleteDialogOpen = true)}>
							{#snippet child({ props: itemProps })}
								<div {...itemProps} class="item danger">
									<UserX size={16} />
									{m.account_delete()}
								</div>
							{/snippet}
						</DropdownMenu.Item>
					</div>
				</div>
			{/snippet}
		</DropdownMenu.Content>
	</DropdownMenu.Portal>
</DropdownMenu.Root>

<DeleteAccountDialog bind:open={deleteDialogOpen} />

<style>
	.menu {
		min-width: 200px;
		padding: var(--space-1);
		border: 1px solid var(--color-border);
		border-radius: var(--radius);
		background: var(--color-surface);
		box-shadow: var(--shadow-popover);
	}

	.item {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		min-height: var(--touch-target);
		padding: 0 var(--space-3);
		border-radius: calc(var(--radius) - var(--space-1));
		font-size: var(--text-md);
		cursor: pointer;
		user-select: none;
	}

	/* Bits UI marca o item ativo (mouse ou teclado) com data-highlighted */
	.item[data-highlighted] {
		background: var(--color-hover);
		outline: none;
	}

	.danger {
		color: var(--color-danger-text);
	}
</style>
