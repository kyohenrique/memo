// Regras da conta, usadas no navegador (atributos do formulário) e no servidor (validação com Zod).

export const PASSWORD_MIN_LENGTH = 8;

// Alto o bastante para senhas de gerenciadores de senha; baixo o bastante para ninguém
// mandar um texto enorme só para deixar o servidor ocupado calculando o hash.
export const PASSWORD_MAX_LENGTH = 256;

// Tamanho máximo de um endereço de e-mail (RFC 5321)
export const EMAIL_MAX_LENGTH = 254;

/** Pessoa logada, como a API devolve (nunca inclui o hash da senha) */
export type AuthUser = {
	id: string;
	email: string;
};

/**
 * O "último uso" de uma sessão é gravado no máximo uma vez por hora: gravar a cada pedido
 * seria uma escrita no banco por clique. Para a lista de aparelhos, a hora basta.
 */
export const SESSION_ACTIVITY_INTERVAL_MS = 60 * 60 * 1000;

/** Um aparelho (sessão aberta) na lista "Aparelhos conectados" */
export type DeviceSession = {
	/** Id da sessão (o hash do token: não serve para entrar na conta) */
	id: string;
	/** "Chrome", "Firefox"... ou `null` se não deu para reconhecer */
	browser: string | null;
	/** "Windows", "Android"... ou `null` se não deu para reconhecer */
	os: string | null;
	/** Celular ou tablet (muda só o ícone) */
	mobile: boolean;
	/** Quando a pessoa entrou nesse navegador */
	createdAt: Date;
	/** Último uso (gravado no máximo uma vez por hora) */
	lastUsedAt: Date;
	/** É este navegador */
	current: boolean;
};
