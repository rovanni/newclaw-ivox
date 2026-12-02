import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Centro } from './Centro';

const base = { estado: 'pronto' as const, economico: false, niveis: { voce: 0, motor: 0 }, tempo: '' };

describe('Centro: estilo mascote (ADR-043)', () => {
  it('o estilo mascote marca o centro e traz a garra, com as unhas, os olhos e a boca', () => {
    const h = renderToStaticMarkup(<Centro {...base} estilo="mascote" />);
    expect(h).toContain('data-centro="mascote"');
    expect(h).toContain('class="garra"');
    expect(h).toContain('garra-unhas');
    expect(h).toContain('garra-olhos');
    expect(h).toContain('garra-boca');
  });

  it('os outros estilos continuam como eram, só com outro data-centro', () => {
    expect(renderToStaticMarkup(<Centro {...base} estilo="circulo" />)).toContain('data-centro="circulo"');
    expect(renderToStaticMarkup(<Centro {...base} estilo="particulas" />)).toContain('data-centro="particulas"');
  });
});
