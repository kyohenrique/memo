// Estado compartilhado da área logada: a lista, os avisos, a nota aberta e as ações que
// envolvem mais de uma parte da tela (criar, mover para a lixeira, restaurar, apagar de vez,
// sair, trocar a senha, excluir a conta). Chega aos componentes por contexto (createContext),
// não por uma variável global.
import { createContext } from 'svelte';
import { goto } from '$app/navigation';
import { resolve } from '$app/paths';
import { page } from '$app/state';
import { apiRequest, type ClientError } from './api-client.js';
import type { AuthUser } from './auth.js';
import { removeAllDrafts, removeDraft } from './drafts.js';
import { errorMessage } from './error-messages.js';
import { formatNumber, pluralForm } from './format.js';
import type { NoteEditor } from './note-editor.svelte.js';
import { createNote, emptyTrash, purgeNote, restoreNote, trashNote } from './notes-api.js';
import { NotesStore } from './notes-store.svelte.js';
import { m } from './paraglide/messages.js';
import { getLocale } from './paraglide/runtime.js';
import { waitForAllPendingSaves } from './pending-saves.js';
import { Toasts } from './toasts.svelte.js';

export class AppState {
	readonly toasts = new Toasts();
	readonly notes = new NotesStore((error, retry) => this.reportError(error, retry));
	/** Editor da nota aberta: salvo antes de sair da conta ou de trocar o idioma */
	activeEditor: NoteEditor | null = null;

	#getUser: () => AuthUser;
	/** Saindo da área logada (logout ou sessão vencida): erros não viram mais avisos */
	#leaving = false;

	constructor(getUser: () => AuthUser) {
		this.#getUser = getUser;
	}

	get user(): AuthUser {
		return this.#getUser();
	}

	/** Mostra o erro num aviso (com "Tentar de novo", se fizer sentido) */
	reportError(error: ClientError, retry?: () => void): void {
		if (this.#leaving) return;
		if (error.code === 'UNAUTHORIZED') {
			// Sessão vencida ou encerrada em outro lugar. O texto não salvo fica no rascunho local.
			this.#leaving = true;
			void goto(resolve('/(auth)/login'), { refreshAll: true });
			return;
		}
		this.toasts.show(errorMessage(error), {
			tone: 'error',
			action: retry ? { label: m.action_retry(), run: retry } : undefined
		});
	}

	/** Salva a nota aberta. `true` se não sobrou nada sem salvar. */
	async flush(): Promise<boolean> {
		return (await this.activeEditor?.save()) ?? true;
	}

	async createNote(): Promise<void> {
		const result = await createNote();
		if (!result.ok) {
			this.reportError(result.error);
			return;
		}
		void this.notes.reload();
		await goto(resolve('/(app)/notes/[id]', { id: result.data.id }));
	}

	/** Move para a lixeira, com "Desfazer". Nota em branco é apagada de vez, sem aviso. */
	async trashNote(editor: NoteEditor): Promise<void> {
		// O texto mais recente vai junto para a lixeira (conflito ou erro: não apaga)
		if (!(await editor.save())) return;

		const id = editor.id;
		const result = await trashNote(id);
		if (!result.ok) {
			this.reportError(result.error);
			return;
		}
		editor.removed = true;
		removeDraft(this.user.id, id);
		void this.notes.reload();
		await goto(resolve('/(app)'));

		if (result.data) {
			this.toasts.show(m.toast_trashed(), {
				action: { label: m.action_undo(), run: () => void this.restoreNote(id) }
			});
		}
	}

	async restoreNote(id: string): Promise<void> {
		const result = await restoreNote(id);
		if (!result.ok) {
			this.reportError(result.error);
			return;
		}
		this.toasts.dismiss();
		void this.notes.reload();
		await goto(resolve('/(app)/notes/[id]', { id }));
	}

	/**
	 * Ao sair de uma nota que ficou em branco: apaga de vez (a lista não se enche de notas vazias).
	 * Se no servidor ela tinha texto (escrito em outro aparelho), a API a mandou para a lixeira
	 * em vez de apagar: aí ela volta na hora. Falhou? Fica como "Nota sem título", sem aviso.
	 */
	async discardBlankNote(id: string): Promise<void> {
		if (this.#leaving) return;
		const result = await trashNote(id);
		if (!result.ok) return;
		if (result.data) await restoreNote(id);
		void this.notes.reload();
	}

	/**
	 * Apaga de vez uma nota da lixeira e volta para a lista da lixeira (sem "Desfazer": não há
	 * como desfazer). Devolve o erro para a janela de confirmação mostrar, ou `null` se acabou.
	 */
	async purgeNote(id: string): Promise<ClientError | null> {
		const result = await purgeNote(id);
		if (!result.ok) {
			const { error } = result;
			// Sessão vencida: o reportError já leva para o login
			if (error.code === 'UNAUTHORIZED') {
				this.reportError(error);
				return null;
			}
			if (error.code !== 'NOTE_NOT_FOUND') return error;
			// A nota já não está na lixeira (apagada ou restaurada em outro aparelho): nada foi
			// apagado aqui. Avisa, recarrega a lista e volta para a lixeira.
			this.toasts.show(m.toast_not_in_trash());
		} else {
			this.toasts.show(m.toast_purged());
		}
		removeDraft(this.user.id, id);
		void this.notes.reload();
		await goto(resolve('/(app)/trash'));
		return null;
	}

	/** Esvazia a lixeira. Devolve o erro para a janela de confirmação mostrar, ou `null`. */
	async emptyTrash(): Promise<ClientError | null> {
		const result = await emptyTrash();
		if (!result.ok) {
			// Sessão vencida: o reportError já leva para o login
			if (result.error.code !== 'UNAUTHORIZED') return result.error;
			this.reportError(result.error);
			return null;
		}

		void this.notes.reload();
		// A nota aberta estava na lixeira: ela não existe mais
		if (page.route.id === '/(app)/trash/[id]') await goto(resolve('/(app)/trash'));

		const locale = getLocale();
		const count = formatNumber(result.data, locale);
		this.toasts.show(
			pluralForm(result.data, locale) === 'one'
				? m.toast_trash_emptied_one({ count })
				: m.toast_trash_emptied_other({ count })
		);
		return null;
	}

	async logout(): Promise<void> {
		const saved = await this.flush();
		this.#leaving = true;
		await apiRequest(resolve('/api/auth/logout'), 'POST');
		// Num computador compartilhado, os rascunhos não ficam para a próxima pessoa.
		// Se algo não pôde ser salvo, eles ficam: perder texto seria pior.
		if (saved) removeAllDrafts(this.user.id);
		await goto(resolve('/(auth)/login'), { refreshAll: true });
	}

	/**
	 * Troca a senha. O servidor encerra todas as sessões e manda um cookie novo para este
	 * navegador: aqui nada muda, e os outros aparelhos voltam para o login no próximo pedido.
	 * Devolve o erro para a janela, ou `null` se deu certo.
	 */
	async changePassword(currentPassword: string, newPassword: string): Promise<ClientError | null> {
		const result = await apiRequest(resolve('/api/account/password'), 'PUT', {
			currentPassword,
			newPassword
		});
		if (!result.ok) {
			// Sessão vencida: o reportError já leva para o login
			if (result.error.code !== 'UNAUTHORIZED') return result.error;
			this.reportError(result.error);
			return null;
		}
		this.toasts.show(m.toast_password_changed());
		return null;
	}

	/** Encerra as sessões dos outros aparelhos e navegadores; esta continua */
	async signOutOthers(): Promise<ClientError | null> {
		const result = await apiRequest<{ ended: number }>(
			resolve('/api/auth/sessions/others'),
			'DELETE'
		);
		if (!result.ok) {
			if (result.error.code !== 'UNAUTHORIZED') return result.error;
			this.reportError(result.error);
			return null;
		}

		const { ended } = result.data;
		const locale = getLocale();
		const count = formatNumber(ended, locale);
		this.toasts.show(
			ended === 0
				? m.toast_no_other_sessions()
				: pluralForm(ended, locale) === 'one'
					? m.toast_signed_out_others_one({ count })
					: m.toast_signed_out_others_other({ count })
		);
		return null;
	}

	/**
	 * Exclui a conta (a API confere a senha). Devolve o erro para a janela mostrar, ou `null`
	 * se deu certo: aí a página já foi para o login.
	 */
	async deleteAccount(password: string): Promise<ClientError | null> {
		const userId = this.user.id;
		const result = await apiRequest(resolve('/api/account'), 'DELETE', { password });
		if (!result.ok) {
			// Sessão vencida: vai para o login (e a janela some junto com a tela)
			if (result.error.code === 'UNAUTHORIZED') this.reportError(result.error);
			return result.error;
		}

		// A conta não existe mais: não há o que salvar, e os erros não viram mais avisos
		this.#leaving = true;
		if (this.activeEditor) this.activeEditor.removed = true;
		// O aviso "Sua conta foi excluída" vai pelo page.state: não aparece no endereço e some
		// ao recarregar a página
		await goto(resolve('/(auth)/login'), { refreshAll: true, state: { accountDeleted: true } });

		// Só depois de a tela da nota fechar (ela grava o rascunho ao sair) e de terminar algum
		// salvamento que estava no caminho: nenhum texto da conta excluída fica no navegador
		await waitForAllPendingSaves();
		removeAllDrafts(userId);
		return null;
	}
}

export const [getApp, setApp] = createContext<AppState>();
