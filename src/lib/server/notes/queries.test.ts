// Confere as partes das consultas que não aparecem nas rotas: o escape da busca e o título
// e a prévia calculados pelo banco. Usa o banco do .env (branch de desenvolvimento).
import { eq } from 'drizzle-orm';
import { afterAll, describe, expect, it } from 'vitest';
import { getNotePreview, getNoteTitle } from '#lib/notes.js';
import { db } from '#lib/server/db/index.js';
import { users } from '#lib/server/db/schema.js';
import { SUMMARY_MAX_LENGTH, createNote, escapeLikePattern, listNotes } from './queries.js';

const runId = crypto.randomUUID();

afterAll(async () => {
	await db.delete(users).where(eq(users.email, `vitest-${runId}@example.test`));
});

describe('escapeLikePattern', () => {
	it('escapes the LIKE wildcards and the escape character itself', () => {
		expect(escapeLikePattern(String.raw`100% a_b C:\x`)).toBe(String.raw`100\% a\_b C:\\x`);
		expect(escapeLikePattern('texto comum')).toBe('texto comum');
	});
});

describe('list summary', () => {
	it('the database finds the same title and preview as the browser does', async () => {
		const [user] = await db
			.insert(users)
			.values({ email: `vitest-${runId}@example.test`, passwordHash: 'not-a-real-hash' })
			.returning({ id: users.id });
		if (!user) throw new Error('user not created');

		const samples = [
			'Lista de compras\nPão, café e leite\n- tomates',
			'\n\n   Título com espaços   \r\n\t\n  Prévia depois de linhas em branco  \nresto',
			'Só uma linha',
			'   \n\t\n  ',
			'',
			'Título\n   \n',
			'Emoji 📝 no título\n😀 na prévia',
			'Windows\r\nline endings\r\n',
			'\tTab no começo\n\tTab na prévia',
			`${'x'.repeat(300)}\n${'y'.repeat(250)}`
		];
		const created = await Promise.all(samples.map((content) => createNote(user.id, content)));
		const { notes } = await listNotes(user.id, { trash: false, query: '' });

		// O banco corta cada linha em 200 caracteres antes de tirar os espaços do fim
		const cut = (line: string) => line.slice(0, SUMMARY_MAX_LENGTH).trimEnd();
		for (const note of created) {
			expect(notes.find((summary) => summary.id === note.id)).toMatchObject({
				title: cut(getNoteTitle(note.content)),
				preview: cut(getNotePreview(note.content))
			});
		}
	});
});
