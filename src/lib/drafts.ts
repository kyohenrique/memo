// Rascunho local: o texto ainda não salvo de cada nota fica guardado no localStorage.
// Se a aba fechar (ou a internet cair) antes de salvar, o app oferece recuperar o texto
// na próxima vez que a nota for aberta. A chave inclui o id da pessoa: num computador
// compartilhado, uma conta não vê os rascunhos da outra, e sair da conta apaga os dela.

export type Draft = {
	content: string;
	/** Versão (`updatedAt`) da nota sobre a qual o texto foi escrito */
	version: Date;
	/** Quando o rascunho foi gravado */
	savedAt: Date;
};

const PREFIX = 'memo-draft:';

const draftKey = (userId: string, noteId: string) => `${PREFIX}${userId}:${noteId}`;

export function readDraft(userId: string, noteId: string): Draft | null {
	try {
		const raw = localStorage.getItem(draftKey(userId, noteId));
		if (!raw) return null;
		const data = JSON.parse(raw) as { content: string; version: string; savedAt: string };
		return {
			content: data.content,
			version: new Date(data.version),
			savedAt: new Date(data.savedAt)
		};
	} catch {
		// localStorage bloqueado (modo privado) ou conteúdo estragado: sem rascunho
		return null;
	}
}

export function writeDraft(userId: string, noteId: string, content: string, version: Date): void {
	try {
		localStorage.setItem(
			draftKey(userId, noteId),
			JSON.stringify({ content, version, savedAt: new Date() })
		);
	} catch {
		// Sem espaço ou sem localStorage: o salvamento no servidor continua funcionando
	}
}

export function removeDraft(userId: string, noteId: string): void {
	try {
		localStorage.removeItem(draftKey(userId, noteId));
	} catch {
		// nada a fazer
	}
}

/** Ao sair da conta: apaga todos os rascunhos desta pessoa */
export function removeAllDrafts(userId: string): void {
	try {
		const prefix = `${PREFIX}${userId}:`;
		const keys = Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i));
		for (const key of keys) {
			if (key?.startsWith(prefix)) localStorage.removeItem(key);
		}
	} catch {
		// nada a fazer
	}
}
