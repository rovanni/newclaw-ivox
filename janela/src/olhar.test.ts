import { describe, expect, it } from 'vitest';
import { direcaoDoOlhar, EVENTO_DO_CURSOR, LIMITE_DO_OLHAR, ouvirCursor, type Cursor } from './olhar';

const centro = { x: 100, y: 100 };

describe('direcaoDoOlhar (ADR-043)', () => {
  it('sem cursor, olha em frente; nada é adivinhado', () => {
    expect(direcaoDoOlhar(null, centro, 200)).toEqual({ yaw: 0, pitch: 0 });
    expect(direcaoDoOlhar({ x: 500, y: 500 }, centro, 0)).toEqual({ yaw: 0, pitch: 0 });
    expect(direcaoDoOlhar({ x: 500, y: 500 }, centro, Number.NaN)).toEqual({ yaw: 0, pitch: 0 });
  });

  it('cursor à direita gira para a direita; abaixo, para baixo; à esquerda e acima, o contrário', () => {
    const d = direcaoDoOlhar({ x: 300, y: 100 }, centro, 200);
    expect(d.yaw).toBeGreaterThan(0.3);
    expect(d.pitch).toBeCloseTo(0, 9);
    expect(direcaoDoOlhar({ x: 100, y: 300 }, centro, 200).pitch).toBeGreaterThan(0.3);
    expect(direcaoDoOlhar({ x: -100, y: 100 }, centro, 200).yaw).toBeLessThan(-0.3);
    expect(direcaoDoOlhar({ x: 100, y: -100 }, centro, 200).pitch).toBeLessThan(-0.3);
  });

  it('cresce com a distância e satura no limite, sem passar dele', () => {
    const perto = direcaoDoOlhar({ x: 130, y: 100 }, centro, 200).yaw;
    const meio = direcaoDoOlhar({ x: 300, y: 100 }, centro, 200).yaw;
    const longe = direcaoDoOlhar({ x: 100000, y: 100 }, centro, 200).yaw;
    expect(perto).toBeGreaterThan(0);
    expect(perto).toBeLessThan(meio);
    expect(meio).toBeLessThan(longe);
    expect(longe).toBeLessThanOrEqual(LIMITE_DO_OLHAR);
    expect(longe).toBeGreaterThan(LIMITE_DO_OLHAR * 0.99);
  });
});

describe('ouvirCursor (ADR-043)', () => {
  const mouse = (x: number, y: number) => Object.assign(new Event('pointermove'), { clientX: x, clientY: y });

  it('entrega o mouse do navegador e o cursor que a casca desktop manda pelo evento', () => {
    const alvo = new EventTarget();
    const vistos: Cursor[] = [];
    ouvirCursor(alvo as unknown as Window, (c) => vistos.push(c));
    alvo.dispatchEvent(mouse(10, 20));
    alvo.dispatchEvent(new CustomEvent(EVENTO_DO_CURSOR, { detail: { x: -40, y: 900 } }));  // fora da janela: vale
    expect(vistos).toEqual([{ x: 10, y: 20 }, { x: -40, y: 900 }]);
  });

  it('ignora o que não é coordenada finita, sem inventar valor', () => {
    const alvo = new EventTarget();
    const vistos: Cursor[] = [];
    ouvirCursor(alvo as unknown as Window, (c) => vistos.push(c));
    for (const detail of [null, {}, { x: '1', y: 2 }, { x: 1, y: Number.NaN }, { x: Infinity, y: 0 }]) {
      alvo.dispatchEvent(new CustomEvent(EVENTO_DO_CURSOR, { detail }));
    }
    expect(vistos).toEqual([]);
  });

  it('a função devolvida desliga as duas escutas', () => {
    const alvo = new EventTarget();
    let n = 0;
    const parar = ouvirCursor(alvo as unknown as Window, () => { n++; });
    alvo.dispatchEvent(mouse(1, 1));
    parar();
    alvo.dispatchEvent(mouse(2, 2));
    alvo.dispatchEvent(new CustomEvent(EVENTO_DO_CURSOR, { detail: { x: 3, y: 3 } }));
    expect(n).toBe(1);
  });
});
