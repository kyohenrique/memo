// Testa as rotas de notas chamando os handlers diretamente. Cada requisição chega com
// `locals.user` já preenchido, como o hooks.server.ts deixaria (a sessão é testada em auth.test.ts).
// Usa o banco do .env (branch de desenvolvimento) e apaga tudo no final.
import { eq, inArray, sql } from 'drizzle-orm';
import { afterAll, describe, expect, it } from 'vitest';
import type { AuthUser } from '#lib/auth.js';
import { MAX_NOTE_LENGTH, MAX_NOTES_PER_USER, MAX_STORAGE_BYTES } from '#lib/notes.js';
import { db } from '#lib/server/db/index.js';
import { notes, rateLimits, users } from '#lib/server/db/schema.js';
import { RATE_LIMITS } from '#lib/server/rate-limit.js';
import * as collection from './+server.js';
import * as single from './[id]/+server.js';
import * as restore from './[id]/restore/+server.js';
import * as permanent from './[id]/permanent/+server.js';
import * as trashRoute from '../trash/+server.js';

type NoteJson = {
	id: string;
	content: string;
	createdAt: string;
	updatedAt: string;
	deletedAt: string | null;
};
type SummaryJson = {
	id: string;
	title: string;
	preview: string;
	updatedAt: string;
	deletedAt: string | null;
};
type ListJson = { notes: SummaryJson[]; counts: { notes: number; trash: number } };

const runId = crypto.randomUUID();
const createdUserIds: string[] = [];

/** Cada teste usa pessoas novas: os limites de requisições de um teste não atrapalham outro */
async function newUser(): Promise<AuthUser> {
	const [user] = await db
		.insert(users)
		.values({
			email: `vitest-${runId}-${createdUserIds.length}@example.test`,
			passwordHash: 'not-a-real-hash'
		})
		.returning({ id: users.id, email: users.email });
	if (!user) throw new Error('user not created');
	createdUserIds.push(user.id);
	return user;
}

async function json<T>(response: Response): Promise<T> {
	return (await response.json()) as T;
}

/** Cliente da API falso, logado como `user` (ou sem sessão, com `null`) */
function apiAs(user: AuthUser | null) {
	function event(method: string, path: string, options: { id?: string; body?: unknown } = {}) {
		const url = new URL(path, 'http://localhost');
		return {
			request: new Request(url, {
				method,
				headers: options.body === undefined ? undefined : { 'content-type': 'application/json' },
				body: options.body === undefined ? undefined : JSON.stringify(options.body)
			}),
			url,
			params: options.id === undefined ? {} : { id: options.id },
			locals: { user, session: null }
		} as never;
	}

	return {
		list: async (query = '') => collection.GET(event('GET', `/api/notes${query}`)),
		create: async (body?: unknown) => collection.POST(event('POST', '/api/notes', { body })),
		get: async (id: string) => single.GET(event('GET', `/api/notes/${id}`, { id })),
		save: async (id: string, body: unknown) =>
			single.PUT(event('PUT', `/api/notes/${id}`, { id, body })),
		trash: async (id: string) => single.DELETE(event('DELETE', `/api/notes/${id}`, { id })),
		restore: async (id: string) => restore.POST(event('POST', `/api/notes/${id}/restore`, { id })),
		purge: async (id: string) =>
			permanent.DELETE(event('DELETE', `/api/notes/${id}/permanent`, { id })),
		emptyTrash: async () => trashRoute.DELETE(event('DELETE', '/api/trash'))
	};
}

type Api = ReturnType<typeof apiAs>;

async function createNoteAs(api: Api, content: string): Promise<NoteJson> {
	const response = await api.create({ content });
	expect(response.status).toBe(201);
	return (await json<{ note: NoteJson }>(response)).note;
}

async function titles(api: Api, query = ''): Promise<string[]> {
	return (await json<ListJson>(await api.list(query))).notes.map((note) => note.title);
}

async function readFromDatabase(id: string) {
	const [row] = await db.select().from(notes).where(eq(notes.id, id));
	return row;
}

afterAll(async () => {
	if (createdUserIds.length === 0) return;
	const keys = createdUserIds.flatMap((id) => [`api:${id}`, `save:${id}`]);
	await db.delete(rateLimits).where(inArray(rateLimits.key, keys));
	// Apagar as pessoas apaga as notas delas (ON DELETE CASCADE)
	await db.delete(users).where(inArray(users.id, createdUserIds));
});

describe('permissions', () => {
	it('nobody reads, saves, trashes or restores a note of someone else', async () => {
		const ana = apiAs(await newUser());
		const bia = apiAs(await newUser());
		const note = await createNoteAs(ana, 'Segredo da Ana');
		const notFound = { error: 'NOTE_NOT_FOUND' };

		const read = await bia.get(note.id);
		expect(read.status).toBe(404);
		expect(await read.json()).toEqual(notFound);

		const save = await bia.save(note.id, { content: 'invadido', updatedAt: note.updatedAt });
		expect(save.status).toBe(404);
		expect(await save.json()).toEqual(notFound);

		const trash = await bia.trash(note.id);
		expect(trash.status).toBe(404);
		expect(await trash.json()).toEqual(notFound);

		// Nem na lista, nem na busca, nem nos totais
		const list = await json<ListJson>(await bia.list('?q=segredo'));
		expect(list).toEqual({ notes: [], counts: { notes: 0, trash: 0 } });

		// Com a nota na lixeira da Ana, a Bia também não consegue restaurar
		expect((await ana.trash(note.id)).status).toBe(200);
		const restored = await bia.restore(note.id);
		expect(restored.status).toBe(404);
		expect(await restored.json()).toEqual(notFound);

		// No banco, a nota continua exatamente como a Ana deixou
		const row = await readFromDatabase(note.id);
		expect(row?.content).toBe('Segredo da Ana');
		expect(row?.deletedAt).not.toBeNull();
	});

	it('every route needs a session', async () => {
		const anonymous = apiAs(null);
		const id = crypto.randomUUID();
		const responses = await Promise.all([
			anonymous.list(),
			anonymous.create({}),
			anonymous.get(id),
			anonymous.save(id, { content: 'x', updatedAt: new Date().toISOString() }),
			anonymous.trash(id),
			anonymous.restore(id),
			anonymous.purge(id),
			anonymous.emptyTrash()
		]);
		for (const response of responses) {
			expect(response.status).toBe(401);
			expect(await response.json()).toEqual({ error: 'UNAUTHORIZED' });
		}
	});

	it('an id that is not a UUID is simply not found (and never reaches the database)', async () => {
		const api = apiAs(await newUser());
		for (const id of ['abc', "1' OR '1'='1", '../../etc/passwd']) {
			const response = await api.get(id);
			expect(response.status).toBe(404);
			expect(await response.json()).toEqual({ error: 'NOTE_NOT_FOUND' });
		}
	});
});

describe('create and read', () => {
	it('creates an empty note with {} and reads it back', async () => {
		const api = apiAs(await newUser());
		const created = await createNoteAs(api, '');
		expect(created).toMatchObject({ content: '', deletedAt: null });
		expect(created.createdAt).toBe(created.updatedAt);

		const response = await api.get(created.id);
		expect(response.status).toBe(200);
		expect((await json<{ note: NoteJson }>(response)).note).toEqual(created);
	});

	it('refuses a body that is not JSON and a note that is too long', async () => {
		const api = apiAs(await newUser());

		const noBody = await api.create();
		expect(noBody.status).toBe(400);
		expect(await noBody.json()).toEqual({ error: 'INVALID_REQUEST' });

		const tooLong = await api.create({ content: 'a'.repeat(MAX_NOTE_LENGTH + 1) });
		expect(tooLong.status).toBe(400);
		expect(await tooLong.json()).toEqual({
			error: 'INVALID_INPUT',
			fields: { content: 'NOTE_TOO_LONG' }
		});
	});
});

describe('save and conflicts', () => {
	it('saves when the version matches and returns the new version', async () => {
		const api = apiAs(await newUser());
		const note = await createNoteAs(api, 'Primeira versão');

		const response = await api.save(note.id, {
			content: 'Segunda versão',
			updatedAt: note.updatedAt
		});
		expect(response.status).toBe(200);
		const saved = (await json<{ note: NoteJson }>(response)).note;
		expect(saved.content).toBe('Segunda versão');
		expect(new Date(saved.updatedAt).getTime()).toBeGreaterThan(new Date(note.updatedAt).getTime());
	});

	it('answers 409 to a device with an old version and never overwrites in silence', async () => {
		const api = apiAs(await newUser());
		const note = await createNoteAs(api, 'Original');

		// Celular e computador abriram a mesma versão; o celular salva primeiro
		const phone = await api.save(note.id, { content: 'Do celular', updatedAt: note.updatedAt });
		expect(phone.status).toBe(200);

		const laptop = await api.save(note.id, {
			content: 'Do computador',
			updatedAt: note.updatedAt
		});
		expect(laptop.status).toBe(409);
		expect(await laptop.json()).toEqual({ error: 'NOTE_CONFLICT' });
		expect((await readFromDatabase(note.id))?.content).toBe('Do celular');
	});

	it('only one of several simultaneous saves with the same version wins', async () => {
		const api = apiAs(await newUser());
		const note = await createNoteAs(api, 'Original');

		const responses = await Promise.all(
			Array.from({ length: 5 }, (_, i) =>
				api.save(note.id, { content: `Aparelho ${i}`, updatedAt: note.updatedAt })
			)
		);
		const statuses = responses.map((response) => response.status).sort();
		expect(statuses).toEqual([200, 409, 409, 409, 409]);
	});

	it('validates the content and the version', async () => {
		const api = apiAs(await newUser());
		const note = await createNoteAs(api, '');

		const tooLong = await api.save(note.id, {
			content: 'a'.repeat(MAX_NOTE_LENGTH + 1),
			updatedAt: note.updatedAt
		});
		expect(tooLong.status).toBe(400);
		expect(await tooLong.json()).toEqual({
			error: 'INVALID_INPUT',
			fields: { content: 'NOTE_TOO_LONG' }
		});

		const badVersion = await api.save(note.id, { content: 'x', updatedAt: 'ontem' });
		expect(badVersion.status).toBe(400);
		expect(await badVersion.json()).toEqual({ error: 'INVALID_INPUT' });

		// Exatamente no limite passa (e o banco aceita)
		const atLimit = await api.save(note.id, {
			content: 'a'.repeat(MAX_NOTE_LENGTH),
			updatedAt: note.updatedAt
		});
		expect(atLimit.status).toBe(200);
	});

	it('a note in the trash cannot be edited', async () => {
		const api = apiAs(await newUser());
		const note = await createNoteAs(api, 'Vai para a lixeira');
		await api.trash(note.id);

		const response = await api.save(note.id, { content: 'x', updatedAt: note.updatedAt });
		expect(response.status).toBe(404);
	});

	it('allows at most 30 saves per minute', async () => {
		const user = await newUser();
		const api = apiAs(user);
		const note = await createNoteAs(api, 'Original');
		// Como se a pessoa já tivesse salvado 30 vezes neste minuto
		await db.insert(rateLimits).values({
			key: `save:${user.id}`,
			count: RATE_LIMITS.saveNote.limit,
			windowStart: sql`now()`
		});

		const response = await api.save(note.id, { content: 'Mais uma', updatedAt: note.updatedAt });
		expect(response.status).toBe(429);
		expect(Number(response.headers.get('retry-after'))).toBeGreaterThan(0);
		expect((await readFromDatabase(note.id))?.content).toBe('Original');
	});
});

describe('trash', () => {
	it('moves to the trash and restores, keeping the place in the list', async () => {
		const api = apiAs(await newUser());
		const note = await createNoteAs(api, 'Nota importante');

		const trashed = await api.trash(note.id);
		expect(trashed.status).toBe(200);
		expect((await json<{ note: NoteJson }>(trashed)).note.deletedAt).not.toBeNull();

		const active = await json<ListJson>(await api.list());
		const trash = await json<ListJson>(await api.list('?trash=1'));
		expect(active.notes).toEqual([]);
		expect(trash.notes.map((item) => item.id)).toEqual([note.id]);
		expect(trash.counts).toEqual({ notes: 0, trash: 1 });

		const restored = await api.restore(note.id);
		expect(restored.status).toBe(200);
		const back = (await json<{ note: NoteJson }>(restored)).note;
		expect(back.deletedAt).toBeNull();
		// A versão não muda: quem estava com a nota aberta continua podendo salvar
		expect(back.updatedAt).toBe(note.updatedAt);
	});

	it('a blank note is deleted for good instead of going to the trash', async () => {
		const api = apiAs(await newUser());
		const note = await createNoteAs(api, '  \n\t\n  ');

		const response = await api.trash(note.id);
		expect(response.status).toBe(204);
		expect(await readFromDatabase(note.id)).toBeUndefined();
		expect((await json<ListJson>(await api.list('?trash=1'))).notes).toEqual([]);
	});

	it('each action needs the note in the right state', async () => {
		const api = apiAs(await newUser());
		const note = await createNoteAs(api, 'Texto');

		expect((await api.restore(note.id)).status).toBe(404); // não está na lixeira
		expect((await api.trash(note.id)).status).toBe(200);
		expect((await api.trash(note.id)).status).toBe(404); // já está na lixeira
	});

	it('notes more than 30 days in the trash are deleted when the list loads', async () => {
		const api = apiAs(await newUser());
		const old = await createNoteAs(api, 'Apagada há 31 dias');
		const recent = await createNoteAs(api, 'Apagada há 29 dias');
		await api.trash(old.id);
		await api.trash(recent.id);
		await db
			.update(notes)
			.set({ deletedAt: sql`now() - interval '31 days'` })
			.where(eq(notes.id, old.id));
		await db
			.update(notes)
			.set({ deletedAt: sql`now() - interval '29 days'` })
			.where(eq(notes.id, recent.id));

		const trash = await json<ListJson>(await api.list('?trash=1'));
		expect(trash.notes.map((item) => item.id)).toEqual([recent.id]);
		expect(trash.counts.trash).toBe(1);
		expect(await readFromDatabase(old.id)).toBeUndefined();
	});
});

describe('list and search', () => {
	it('lists by last edit with title and preview, without the full text', async () => {
		const api = apiAs(await newUser());
		const first = await createNoteAs(api, 'Primeira\nlinha dois');
		const second = await createNoteAs(api, '\n\n  Segunda  \n\n  prévia  \nresto');
		const empty = await createNoteAs(api, '');

		// Editar a primeira faz ela subir para o topo
		await api.save(first.id, {
			content: 'Primeira editada\nlinha dois',
			updatedAt: first.updatedAt
		});

		const list = await json<ListJson>(await api.list());
		expect(list.notes.map((item) => item.id)).toEqual([first.id, empty.id, second.id]);
		expect(list.notes.map(({ title, preview }) => ({ title, preview }))).toEqual([
			{ title: 'Primeira editada', preview: 'linha dois' },
			{ title: '', preview: '' },
			{ title: 'Segunda', preview: 'prévia' }
		]);
		expect(Object.keys(list.notes[0] ?? {}).sort()).toEqual([
			'deletedAt',
			'id',
			'preview',
			'title',
			'updatedAt'
		]);
		expect(list.counts).toEqual({ notes: 3, trash: 0 });
	});

	it('searches without caring about case, accents included', async () => {
		const api = apiAs(await newUser());
		await createNoteAs(api, 'Lista de Compras\npão');
		await createNoteAs(api, 'Café da manhã');
		await createNoteAs(api, 'Outra coisa');

		expect(await titles(api, '?q=COMPRAS')).toEqual(['Lista de Compras']);
		expect(await titles(api, `?q=${encodeURIComponent('MANHÃ')}`)).toEqual(['Café da manhã']);
		expect(await titles(api, '?q=%20%20compras%20%20')).toEqual(['Lista de Compras']);
		expect(await titles(api, '?q=nada-disso')).toEqual([]);
	});

	it('treats % _ and \\ in the search as plain text', async () => {
		const api = apiAs(await newUser());
		for (const content of ['100% natural', '1000 natural', 'a_b', 'axb', String.raw`C:\temp`]) {
			await createNoteAs(api, content);
		}
		const search = (text: string) => titles(api, `?q=${encodeURIComponent(text)}`);

		expect(await search('100%')).toEqual(['100% natural']);
		expect(await search('a_b')).toEqual(['a_b']);
		expect(await search(String.raw`C:\t`)).toEqual([String.raw`C:\temp`]);
		expect(await search('%')).toEqual(['100% natural']);
	});

	it('searches only the tab that was asked for', async () => {
		const api = apiAs(await newUser());
		await createNoteAs(api, 'Receita ativa');
		const trashed = await createNoteAs(api, 'Receita apagada');
		await api.trash(trashed.id);

		expect(await titles(api, '?q=receita')).toEqual(['Receita ativa']);
		expect(await titles(api, '?q=receita&trash=1')).toEqual(['Receita apagada']);
	});

	it('validates the query string', async () => {
		const api = apiAs(await newUser());
		expect((await api.list('?trash=talvez')).status).toBe(400);
		expect((await api.list(`?q=${'a'.repeat(201)}`)).status).toBe(400);
	});
});

describe('storage limits', () => {
	/** Enche a conta direto no banco: `count` notas com `length` letras "a" (1 byte cada) */
	async function fill(userId: string, count: number, length: number, trashed = false) {
		await db.execute(sql`
			INSERT INTO notes (user_id, content, deleted_at)
			SELECT ${userId}, repeat('a', ${length}::int), ${trashed ? sql`now()` : sql`NULL`}
			FROM generate_series(1, ${count}::int)`);
	}

	it('refuses a new note after the limit of notes, counting the trash', async () => {
		const user = await newUser();
		const api = apiAs(user);
		await fill(user.id, MAX_NOTES_PER_USER - 2, 0);
		await fill(user.id, 1, 1, true);

		expect((await api.create({})).status).toBe(201);
		const refused = await api.create({});
		expect(refused.status).toBe(403);
		expect(await refused.json()).toEqual({ error: 'NOTE_LIMIT_REACHED' });
	});

	it('counts bytes, not characters, and the trash too', async () => {
		const user = await newUser();
		const api = apiAs(user);
		// 49 notas de 100.000 bytes, uma delas na lixeira: 4.900.000 bytes
		await fill(user.id, 48, 100_000);
		await fill(user.id, 1, 100_000, true);

		// "é" ocupa 2 bytes: 50.000 caracteres = 100.000 bytes, e a conta chega a 5.000.000
		const accents = await createNoteAs(api, 'é'.repeat(50_000));
		expect(4_900_000 + 100_000).toBe(MAX_STORAGE_BYTES);

		const refused = await api.create({ content: 'a' });
		expect(refused.status).toBe(403);
		expect(await refused.json()).toEqual({ error: 'STORAGE_LIMIT_REACHED' });
		// Nota vazia ainda cabe: não ocupa nenhum byte
		expect((await api.create({})).status).toBe(201);

		// Crescer passa do limite; diminuir sempre pode
		const grow = await api.save(accents.id, {
			content: 'é'.repeat(50_000) + 'a',
			updatedAt: accents.updatedAt
		});
		expect(grow.status).toBe(403);
		expect(await grow.json()).toEqual({ error: 'STORAGE_LIMIT_REACHED' });

		const shrink = await api.save(accents.id, {
			content: 'é'.repeat(49_999),
			updatedAt: accents.updatedAt
		});
		expect(shrink.status).toBe(200);
		// Liberou 2 bytes: agora cabe uma nota com 2 letras
		expect((await api.create({ content: 'ab' })).status).toBe(201);
		expect((await api.create({ content: 'a' })).status).toBe(403);
	});
});

describe('delete forever', () => {
	it('deletes forever only a note that is already in the trash', async () => {
		const api = apiAs(await newUser());
		const note = await createNoteAs(api, 'Rascunho antigo');
		const notFound = { error: 'NOTE_NOT_FOUND' };

		// Ativa: não apaga de vez (tem de passar pela lixeira antes)
		const active = await api.purge(note.id);
		expect(active.status).toBe(404);
		expect(await active.json()).toEqual(notFound);
		expect(await readFromDatabase(note.id)).toBeDefined();

		expect((await api.trash(note.id)).status).toBe(200);
		const purged = await api.purge(note.id);
		expect(purged.status).toBe(204);
		expect(await readFromDatabase(note.id)).toBeUndefined();
		expect((await api.get(note.id)).status).toBe(404);

		// Pedido repetido: a nota já não existe
		expect((await api.purge(note.id)).status).toBe(404);
		// Id que não é UUID nem chega ao banco
		expect((await api.purge('not-a-uuid')).status).toBe(404);
	});

	it('nobody deletes forever a note of someone else', async () => {
		const ana = apiAs(await newUser());
		const bia = apiAs(await newUser());
		const note = await createNoteAs(ana, 'Segredo da Ana');
		await ana.trash(note.id);

		const attempt = await bia.purge(note.id);
		expect(attempt.status).toBe(404);
		expect(await attempt.json()).toEqual({ error: 'NOTE_NOT_FOUND' });

		// A Bia esvazia a lixeira dela: a da Ana continua igual
		expect(await json(await bia.emptyTrash())).toEqual({ deleted: 0 });
		expect((await readFromDatabase(note.id))?.deletedAt).not.toBeNull();
	});

	it('empties the trash and keeps the active notes', async () => {
		const api = apiAs(await newUser());
		const kept = await createNoteAs(api, 'Fica');
		for (const content of ['Some 1', 'Some 2']) {
			const note = await createNoteAs(api, content);
			await api.trash(note.id);
		}

		const emptied = await api.emptyTrash();
		expect(emptied.status).toBe(200);
		expect(await emptied.json()).toEqual({ deleted: 2 });

		const list = await json<ListJson>(await api.list());
		expect(list.counts).toEqual({ notes: 1, trash: 0 });
		expect(list.notes.map((note) => note.id)).toEqual([kept.id]);

		// Lixeira já vazia não é erro
		expect(await json(await api.emptyTrash())).toEqual({ deleted: 0 });
	});

	it('frees space for new notes', async () => {
		const user = await newUser();
		const api = apiAs(user);
		await db.execute(sql`
			INSERT INTO notes (user_id, content, deleted_at)
			SELECT ${user.id}, 'Na lixeira', now() FROM generate_series(1, ${MAX_NOTES_PER_USER}::int)`);
		expect((await api.create({})).status).toBe(403);

		expect(await json(await api.emptyTrash())).toEqual({ deleted: MAX_NOTES_PER_USER });
		expect((await api.create({})).status).toBe(201);
	});
});
