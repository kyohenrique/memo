// Dados falsos para as telas enquanto não existe backend.
// Abrir qualquer página com ?empty mostra as listas vazias (para ver os estados vazios).

import type { Note } from './notes.js';

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

const now = Date.now();
const ago = (ms: number) => new Date(now - ms);

const fakeNotes: Note[] = [
	{
		id: 'shopping',
		content:
			'Lista de compras\nPão, café e leite de aveia\n\n- tomates\n- manjericão\n- queijo minas',
		createdAt: ago(3 * DAY),
		updatedAt: ago(5 * MINUTE),
		deletedAt: null
	},
	{
		id: 'weekend',
		content:
			'Ideias para o fim de semana\nTrilha cedo, se não chover.\n\nDepois, almoço na casa da Bia e cinema à noite.',
		createdAt: ago(2 * DAY),
		updatedAt: ago(3 * HOUR),
		deletedAt: null
	},
	{
		id: 'travel',
		content: [
			'Diário de viagem',
			'Primeiro dia na serra. O ônibus atrasou uma hora, mas a estrada compensou: neblina baixa, curvas lentas e cheiro de mato molhado entrando pela janela.',
			'A pousada é pequena e silenciosa. Do quarto dá para ver o vale inteiro, e à noite as luzes da cidade lá embaixo parecem um mapa aceso.',
			'Jantei sopa de mandioquinha com pão caseiro. A dona da pousada contou que faz o pão toda madrugada desde que abriu o lugar, há vinte anos.',
			'Amanhã quero subir até o mirante antes do nascer do sol. Separei casaco, lanterna e uma garrafa de café.',
			'Coisas para lembrar: comprar mel no mercado da praça, mandar fotos para a família, anotar o nome daquela trilha que o guia indicou.',
			'Segundo dia. O mirante valeu cada degrau. O sol apareceu devagar, primeiro laranja e depois branco, e o vale foi clareando por partes.',
			'Passei a tarde lendo na varanda. Não abri o celular nenhuma vez, o que já é uma pequena vitória.'
		].join('\n\n'),
		createdAt: ago(6 * DAY),
		updatedAt: ago(DAY + 2 * HOUR),
		deletedAt: null
	},
	{
		id: 'reading',
		content: 'Reading list\nFinish the novel I started in October.\n\nThen pick something short.',
		createdAt: ago(10 * DAY),
		updatedAt: ago(4 * DAY),
		deletedAt: null
	},
	{
		id: 'recipe',
		content:
			'Receita de pão de queijo\n500 g de polvilho azedo\n250 ml de leite\n100 ml de óleo\n2 ovos\n200 g de queijo meia cura ralado\nSal a gosto',
		createdAt: ago(40 * DAY),
		updatedAt: ago(20 * DAY),
		deletedAt: null
	},
	{
		id: 'empty',
		content: '\n\n',
		createdAt: ago(400 * DAY),
		updatedAt: ago(400 * DAY),
		deletedAt: null
	},
	{
		id: 'old-draft',
		content: 'Rascunho antigo\nTexto que não preciso mais.',
		createdAt: ago(30 * DAY),
		updatedAt: ago(15 * DAY),
		deletedAt: ago(2 * DAY)
	},
	{
		id: 'phones',
		content: 'Telefones úteis\nEncanador, eletricista e o chaveiro da esquina.',
		createdAt: ago(60 * DAY),
		updatedAt: ago(45 * DAY),
		deletedAt: ago(12 * DAY)
	}
];

export const fakeUser = { email: 'you@example.com' };

export function getFakeNotes(url: URL): Note[] {
	return url.searchParams.has('empty') ? [] : fakeNotes;
}
