// Edição de uma nota: o texto local, a versão do servidor, o salvamento (botão, atalho e
// automático), o rascunho local e o conflito entre aparelhos. O componente Editor só desenha.
import type { ClientError } from './api-client.js';
import { readDraft, removeDraft, writeDraft, type Draft } from './drafts.js';
import { fetchNote, saveNote } from './notes-api.js';
import type { Note } from './notes.js';
import { trackSave } from './pending-saves.js';

export type SaveStatus = 'unsaved' | 'saving' | 'saved';

/** Salvamento automático: 5 s depois que a pessoa para de digitar */
const AUTOSAVE_DELAY_MS = 5000;
/** O rascunho local é gravado 1 s depois da última tecla (e na hora, se a aba for fechada) */
const DRAFT_DELAY_MS = 1000;
/** Sem internet ou servidor fora do ar: tenta de novo sozinho depois de 10 s */
const RETRY_DELAY_MS = 10_000;

const RETRYABLE: ClientError['code'][] = ['NETWORK_ERROR', 'SERVER_ERROR', 'RATE_LIMITED'];

type Options = {
	userId: string;
	onSaved: (note: Note) => void;
	onError: (error: ClientError, retry?: () => void) => void;
};

export class NoteEditor {
	readonly id: string;
	/** Texto na tela */
	content = $state('');
	/** Último texto que o servidor confirmou */
	savedContent = $state('');
	/** Versão (`updatedAt`) da nota da última vez que ela foi lida ou salva */
	version: Date;
	saving = $state(false);
	/** A nota mudou no servidor: a pessoa precisa escolher qual versão fica */
	conflict = $state(false);
	/** Rascunho de uma visita anterior, oferecido para recuperar */
	draft = $state<Draft | null>(null);
	/** A nota foi para a lixeira (ou apagada de vez): não há mais o que salvar nem limpar */
	removed = false;

	// Getters, e não $derived: o salvamento continua depois que a tela da nota sai, e um
	// $derived pertence ao componente que criou o editor. Quando o componente é destruído,
	// o $derived congela no último valor (aviso "derived_inert" do Svelte). Com `dirty`
	// congelado em `true`, o laço de #run salvava sem parar. Um getter recalcula a partir
	// do $state a cada leitura (o $state não congela) e continua reativo na tela.

	/** Há texto na tela que o servidor ainda não confirmou */
	get dirty(): boolean {
		return this.content !== this.savedContent;
	}

	get status(): SaveStatus {
		if (this.saving) return 'saving';
		return this.dirty ? 'unsaved' : 'saved';
	}

	/** Nota sem nenhum texto, nem na tela nem no servidor */
	get blank(): boolean {
		return this.content.trim() === '' && this.savedContent.trim() === '';
	}

	#options: Options;
	#running: Promise<boolean> | null = null;
	#autosaveTimer: ReturnType<typeof setTimeout> | undefined;
	#draftTimer: ReturnType<typeof setTimeout> | undefined;
	#retryTimer: ReturnType<typeof setTimeout> | undefined;
	/** Já avisou do erro atual (sem internet, o aviso não se repete a cada nova tentativa) */
	#errorShown = false;
	/** A tela desta nota já saiu: sem novas tentativas automáticas (o rascunho guarda o texto) */
	#disposed = false;

	constructor(note: Note, options: Options) {
		this.id = note.id;
		this.content = note.content;
		this.savedContent = note.content;
		this.version = $state(note.updatedAt);
		this.#options = options;

		// Nota na lixeira é só leitura: não há rascunho para oferecer
		if (note.deletedAt === null) {
			const draft = readDraft(options.userId, note.id);
			if (draft && draft.content !== note.content) this.draft = draft;
			else if (draft) removeDraft(options.userId, note.id);
		}
	}

	/** A pessoa digitou (o texto já está em `content`): agenda o rascunho e o salvamento automático */
	changed(): void {
		clearTimeout(this.#draftTimer);
		this.#draftTimer = setTimeout(() => this.writeDraftNow(), DRAFT_DELAY_MS);
		clearTimeout(this.#autosaveTimer);
		this.#autosaveTimer = setTimeout(() => void this.save(), AUTOSAVE_DELAY_MS);
	}

	/** Grava o rascunho agora (também quando a aba vai para o fundo ou vai fechar) */
	writeDraftNow(): void {
		clearTimeout(this.#draftTimer);
		if (this.dirty) writeDraft(this.#options.userId, this.id, this.content, this.version);
	}

	/**
	 * Salva, se houver algo para salvar. Devolve `true` se no fim tudo ficou salvo.
	 * Chamar de novo durante um salvamento não dispara outro em paralelo: o mesmo ciclo
	 * percebe o texto novo e salva mais uma vez quando o primeiro terminar.
	 */
	save(): Promise<boolean> {
		clearTimeout(this.#autosaveTimer);
		clearTimeout(this.#retryTimer);
		if (this.#running) return this.#running;
		if (this.removed) return Promise.resolve(true);
		if (!this.dirty || this.conflict) return Promise.resolve(!this.dirty);

		const running = this.#run().finally(() => (this.#running = null));
		this.#running = running;
		trackSave(this.id, running);
		return running;
	}

	async #run(): Promise<boolean> {
		this.saving = true;
		try {
			while (this.dirty && !this.conflict) {
				const content = this.content;
				const result = await saveNote(this.id, content, this.version);

				if (result.ok) {
					this.savedContent = content;
					this.version = result.data.updatedAt;
					this.#errorShown = false;
					this.#options.onSaved(result.data);
					continue;
				}

				if (result.error.code === 'NOTE_CONFLICT') {
					this.conflict = true;
				} else {
					this.#fail(result.error);
				}
				this.writeDraftNow();
				return false;
			}

			// Tudo salvo: o rascunho local não é mais necessário
			if (!this.dirty) removeDraft(this.#options.userId, this.id);
			return !this.dirty;
		} finally {
			this.saving = false;
		}
	}

	#fail(error: ClientError): void {
		if (!this.#errorShown) {
			this.#errorShown = true;
			this.#options.onError(error, () => void this.save());
		}
		if (!this.#disposed && RETRYABLE.includes(error.code)) {
			this.#retryTimer = setTimeout(() => void this.save(), RETRY_DELAY_MS);
		}
	}

	/** Conflito → "Manter a minha": grava o texto da tela por cima da versão atual do servidor */
	async keepMine(): Promise<void> {
		const current = await this.#fetchCurrent();
		if (!current) return;
		this.version = current.updatedAt;
		this.conflict = false;
		await this.save();
	}

	/** Conflito → "Carregar a do servidor": troca o texto da tela pelo do servidor */
	async loadFromServer(): Promise<void> {
		const current = await this.#fetchCurrent();
		if (!current) return;
		this.content = current.content;
		this.savedContent = current.content;
		this.version = current.updatedAt;
		this.conflict = false;
		removeDraft(this.#options.userId, this.id);
		// A lista desta aba ainda mostra a versão antiga (título, prévia e posição)
		this.#options.onSaved(current);
	}

	async #fetchCurrent(): Promise<Note | null> {
		const result = await fetchNote(this.id);
		if (result.ok && result.data.deletedAt === null) return result.data;
		// Na lixeira (ou apagada) em outro aparelho: o texto da tela continua no rascunho
		this.conflict = false;
		this.#options.onError(result.ok ? { code: 'NOTE_NOT_FOUND' } : result.error);
		return null;
	}

	/**
	 * Recupera o rascunho. A versão volta a ser a do rascunho: se a nota mudou no servidor
	 * depois que ele foi escrito, o salvamento dá 409 e a pessoa escolhe (nada é sobrescrito em silêncio).
	 */
	recoverDraft(): void {
		if (!this.draft) return;
		this.content = this.draft.content;
		this.version = this.draft.version;
		this.draft = null;
		void this.save();
	}

	discardDraft(): void {
		this.draft = null;
		if (!this.dirty) removeDraft(this.#options.userId, this.id);
	}

	/** A tela da nota vai sumir: grava o rascunho e salva o que faltar (o salvamento continua sozinho) */
	dispose(): void {
		this.#disposed = true;
		clearTimeout(this.#autosaveTimer);
		clearTimeout(this.#retryTimer);
		this.writeDraftNow();
		void this.save();
	}
}
