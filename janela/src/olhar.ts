/**
 * Para onde o mascote olha (ADR-043 do NewClaw). Os olhos seguem o cursor do mouse, em qualquer ponto da tela.
 *
 * No navegador, a página só recebe o mouse enquanto ele está sobre ela (`pointermove`). Na casca desktop, o mouse quase
 * sempre está fora da janela do mascote, então a casca lê o cursor do sistema e o entrega à página por um evento do
 * próprio `window`, com as coordenadas no sistema da página (pixels CSS a partir do canto da janela, podendo ser
 * negativas ou maiores que a janela):
 *
 *     window.dispatchEvent(new CustomEvent('mascote-cursor', { detail: { x, y } }))
 *
 * Esse evento é o contrato entre a casca (repositório `newclaw-mascote`) e esta janela. A página não adivinha nada: sem
 * nenhum cursor recebido, o mascote olha em frente.
 */

export const EVENTO_DO_CURSOR = 'mascote-cursor';

export interface Cursor { x: number; y: number }
export interface Olhar { yaw: number; pitch: number }

/** Quanto, no máximo, o olho gira em cada direção (radianos): perto de 35 graus, para a pupila não sumir de lado. */
export const LIMITE_DO_OLHAR = 0.62;

/**
 * O giro de um olho que está em `centro` (na tela) para olhar o `cursor`. `yaw` positivo olha para a direita da tela e
 * `pitch` positivo olha para baixo. A tangente hiperbólica suaviza: perto do olho o giro cresce com a distância, e longe
 * ele satura no limite, sem passar dele. `alcance` é a distância em que o olho já gira quase meio limite.
 */
export function direcaoDoOlhar(cursor: Cursor | null, centro: Cursor, alcance: number, limite = LIMITE_DO_OLHAR): Olhar {
  if (!cursor || !(alcance > 0)) return { yaw: 0, pitch: 0 };
  return {
    yaw: limite * Math.tanh((cursor.x - centro.x) / alcance),
    pitch: limite * Math.tanh((cursor.y - centro.y) / alcance),
  };
}

/**
 * Escuta o cursor: o `pointermove` do navegador e o evento da casca desktop. Devolve a função que desliga as duas
 * escutas. Coordenadas que não são números finitos são ignoradas, nunca viram um palpite.
 */
export function ouvirCursor(alvo: Window, aoMudar: (c: Cursor) => void): () => void {
  const entrega = (x: unknown, y: unknown) => {
    if (typeof x === 'number' && typeof y === 'number' && Number.isFinite(x) && Number.isFinite(y)) aoMudar({ x, y });
  };
  const mouse = (ev: Event) => entrega((ev as PointerEvent).clientX, (ev as PointerEvent).clientY);
  const casca = (ev: Event) => { const d = (ev as CustomEvent<{ x?: unknown; y?: unknown }>).detail; if (d) entrega(d.x, d.y); };
  alvo.addEventListener('pointermove', mouse);
  alvo.addEventListener(EVENTO_DO_CURSOR, casca);
  return () => { alvo.removeEventListener('pointermove', mouse); alvo.removeEventListener(EVENTO_DO_CURSOR, casca); };
}
