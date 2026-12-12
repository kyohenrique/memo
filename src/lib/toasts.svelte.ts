// Aviso discreto no rodapé da tela ("toast"), um de cada vez.
// Some sozinho depois de alguns segundos, mas fica parado enquanto o mouse ou o foco
// estão nele (quem precisa de mais tempo para ler ou alcançar o botão consegue).

export type ToastAction = {
	label: string;
	run: () => void;
};

export type Toast = {
	id: number;
	message: string;
	tone: 'info' | 'error';
	action?: ToastAction;
};

const DURATION_MS = { info: 5000, error: 8000 };

export class Toasts {
	current = $state<Toast | null>(null);

	#timer: ReturnType<typeof setTimeout> | undefined;
	#nextId = 0;

	show(message: string, options: { tone?: Toast['tone']; action?: ToastAction } = {}): void {
		this.current = {
			id: ++this.#nextId,
			message,
			tone: options.tone ?? 'info',
			action: options.action
		};
		this.resume();
	}

	dismiss(): void {
		clearTimeout(this.#timer);
		this.current = null;
	}

	pause(): void {
		clearTimeout(this.#timer);
	}

	resume(): void {
		clearTimeout(this.#timer);
		const toast = this.current;
		if (toast) this.#timer = setTimeout(() => this.dismiss(), DURATION_MS[toast.tone]);
	}
}
