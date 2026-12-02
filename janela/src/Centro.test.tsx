import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Centro } from './Centro';
import { Polvo } from './Polvo';

const base = { estado: 'pronto' as const, economico: false, niveis: { voce: 0, motor: 0 }, tempo: '' };

describe('Centro: estilo mascote (ADR-043)', () => {
  it('o estilo mascote marca o centro e abre o polvo 3D, com o brilho e a tela de desenho', () => {
    const h = renderToStaticMarkup(<Centro {...base} estilo="mascote" />);
    expect(h).toContain('data-centro="mascote"');
    expect(h).toContain('class="polvo3d"');
    expect(h).toContain('polvo-brilho');
    expect(h).toContain('<canvas');
  });

  it('os outros estilos não carregam o polvo 3D e continuam como eram', () => {
    const circulo = renderToStaticMarkup(<Centro {...base} estilo="circulo" />);
    const particulas = renderToStaticMarkup(<Centro {...base} estilo="particulas" />);
    expect(circulo).toContain('data-centro="circulo"');
    expect(particulas).toContain('data-centro="particulas"');
    expect(circulo).not.toContain('polvo3d');
    expect(particulas).not.toContain('polvo3d');
  });

  it('sem WebGL, a janela cai no polvo em SVG: o mesmo personagem, com tentáculos, olhos e boca', () => {
    const h = renderToStaticMarkup(<Polvo />);
    expect(h).toContain('class="polvo"');
    expect(h).toContain('polvo-tentaculos');
    expect(h).toContain('polvo-olhos');
    expect(h).toContain('polvo-boca');
  });
});
