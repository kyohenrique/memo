// Salvamentos em andamento, por nota. Ao abrir uma nota, a página espera o salvamento dela
// terminar antes de buscá-la: sem isso, voltar rápido para a nota que acabou de ser deixada
// poderia carregar a versão de antes do salvamento (e o próximo salvamento daria 409).
// Estado no módulo é seguro aqui: a área logada roda só no navegador (ssr = false).

const pendingSaves = new Map<string, Promise<unknown>>();

export function trackSave(noteId: string, save: Promise<unknown>): void {
	pendingSaves.set(noteId, save);
	void save.finally(() => {
		if (pendingSaves.get(noteId) === save) pendingSaves.delete(noteId);
	});
}

export async function waitForPendingSave(noteId: string): Promise<void> {
	await pendingSaves.get(noteId);
}

/** Espera todos os salvamentos em andamento terminarem (deu certo ou não) */
export async function waitForAllPendingSaves(): Promise<void> {
	await Promise.allSettled(pendingSaves.values());
}
