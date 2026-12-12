// Senhas: o banco nunca guarda a senha, só o hash argon2 dela.
// Hash é uma "impressão digital" de mão única: dá para conferir se uma senha bate,
// mas não dá para voltar do hash para a senha.
import { hash, verify } from '@node-rs/argon2';

// argon2id com os parâmetros recomendados pela OWASP: 19 MiB de memória, 2 passadas, 1 thread.
// São os padrões da biblioteca; ficam escritos aqui para a escolha ficar visível.
// Cada hash leva um "sal" aleatório, então a mesma senha gera hashes diferentes.
const options = { memoryCost: 19456, timeCost: 2, parallelism: 1, outputLen: 32 };

export function hashPassword(password: string): Promise<string> {
	return hash(password, options);
}

/** O hash guarda o sal e os parâmetros usados; o `verify` lê tudo de lá */
export function verifyPassword(passwordHash: string, password: string): Promise<boolean> {
	return verify(passwordHash, password);
}

let dummyHash: Promise<string> | undefined;

/**
 * Confere a senha mesmo quando o e-mail não tem conta (aí compara com um hash qualquer e
 * devolve `false`). Assim o login demora o mesmo tanto nos dois casos, e quem mede o tempo
 * da resposta não consegue descobrir quais e-mails estão cadastrados.
 */
export async function verifyPasswordOrDummy(
	passwordHash: string | null,
	password: string
): Promise<boolean> {
	if (passwordHash) return verifyPassword(passwordHash, password);
	dummyHash ??= hashPassword('not-a-real-password');
	await verifyPassword(await dummyHash, password);
	return false;
}
