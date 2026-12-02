import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { criarPolvo, tuboAfunilado } from './modelo3d';

type Olhares = [{ yaw: number; pitch: number }, { yaw: number; pitch: number }];
const emFrente: Olhares = [{ yaw: 0, pitch: 0 }, { yaw: 0, pitch: 0 }];

describe('tuboAfunilado (ADR-043)', () => {
  const curva = new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0, 0), new THREE.Vector3(1, -0.5, 0), new THREE.Vector3(2, -0.4, 0.3), new THREE.Vector3(3, 0, 0.2)]);

  it('tem um anel de vértices por divisão ao longo, todos finitos', () => {
    const g = tuboAfunilado(curva, 20, 8, 0.3, 0.05);
    expect(g.getAttribute('position').count).toBe(21 * 9);
    expect(g.getAttribute('normal').count).toBe(21 * 9);
    expect(g.getIndex()!.count).toBe(20 * 8 * 6);
    for (const v of g.getAttribute('position').array) expect(Number.isFinite(v)).toBe(true);
  });

  it('afunila: o primeiro anel tem o raio de início e o último, o de fim', () => {
    const g = tuboAfunilado(curva, 20, 8, 0.3, 0.05);
    const pos = g.getAttribute('position');
    const raioDoAnel = (anel: number, t: number) =>
      new THREE.Vector3().fromBufferAttribute(pos, anel * 9).distanceTo(curva.getPointAt(t));
    expect(raioDoAnel(0, 0)).toBeCloseTo(0.3, 2);
    expect(raioDoAnel(20, 1)).toBeCloseTo(0.05, 2);
  });
});

describe('criarPolvo (ADR-043)', () => {
  it('monta o corpo, com oito tentáculos, e os dois olhos em lados opostos', () => {
    const polvo = criarPolvo();
    const corpo = polvo.raiz.children[0];
    const tentaculos = corpo.children.filter((c) => c instanceof THREE.Group && c !== polvo.olhos[0] && c !== polvo.olhos[1]);
    expect(tentaculos).toHaveLength(8);
    const [esq, dir] = polvo.posicoesDosOlhos();
    expect(esq.x).toBeLessThan(0);
    expect(dir.x).toBeGreaterThan(0);
    polvo.descartar();
  });

  it('cada olho gira para onde o olhar manda, e a cabeça acompanha um pouco', () => {
    const polvo = criarPolvo();
    polvo.animar(0, 'pronto', 0, [{ yaw: 0.5, pitch: -0.3 }, { yaw: 0.4, pitch: -0.2 }]);
    expect(polvo.olhos[0].rotation.y).toBeCloseTo(0.5, 9);
    expect(polvo.olhos[0].rotation.x).toBeCloseTo(-0.3, 9);
    expect(polvo.olhos[1].rotation.y).toBeCloseTo(0.4, 9);
    for (let i = 0; i < 60; i++) polvo.animar(i / 60, 'pronto', 0, [{ yaw: 0.5, pitch: 0 }, { yaw: 0.5, pitch: 0 }]);
    expect(polvo.raiz.children[0].rotation.y).toBeGreaterThan(0.05);  // a cabeça virou para a direita
    polvo.descartar();
  });

  it('o estado muda o corpo: erro murcha, aprovação salta, e o volume abre a boca', () => {
    const polvo = criarPolvo();
    const corpo = polvo.raiz.children[0];
    polvo.animar(0.34, 'erro', 0, emFrente);
    expect(corpo.position.y).toBeLessThan(0);
    polvo.animar(0.34, 'aprovacao', 0, emFrente);
    expect(corpo.position.y).toBeGreaterThan(0);
    polvo.animar(0.34, 'pronto', 0, emFrente);
    expect(corpo.position.y).toBe(0);
    const boca = corpo.children.find((c) => c instanceof THREE.Mesh && (c.geometry as THREE.BufferGeometry).type === 'TorusGeometry')!;
    polvo.animar(0.34, 'falando', 0, emFrente);
    const fechada = boca.scale.y;
    polvo.animar(0.34, 'falando', 0.9, emFrente);
    expect(boca.scale.y).toBeGreaterThan(fechada * 2);
    polvo.descartar();
  });

  it('cor de estado que o three não entende é ignorada, sem quebrar', () => {
    const polvo = criarPolvo();
    expect(() => polvo.definirCorDoEstado('')).not.toThrow();
    expect(() => polvo.definirCorDoEstado('#ffd400')).not.toThrow();
    polvo.descartar();
  });
});
