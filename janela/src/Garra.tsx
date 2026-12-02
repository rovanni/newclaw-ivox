/**
 * A garra: o desenho provisório do mascote (ADR-043 do NewClaw, Etapa 1). É um SVG próprio, feito aqui, sem imagem de
 * terceiros. A arte definitiva é a última etapa da ADR e entra no lugar deste arquivo.
 *
 * O desenho não decide nada: o estado da tela chega por `data-cor` no pai (`.centro`) e o volume pela variável CSS
 * `--nivel` (0 a 1), escrita pelo `Centro`. Cada estado tem o seu movimento no CSS (`.garra` em `estilo.css`).
 */
export function Garra() {
  return (
    <svg viewBox="0 0 400 400" aria-hidden="true" className="garra">
      <defs>
        <radialGradient id="garraCorpo" cx="40%" cy="32%" r="75%">
          <stop offset="0%" style={{ stopColor: 'var(--cor-voz)' }} stopOpacity=".95" />
          <stop offset="100%" style={{ stopColor: 'var(--globo-mar)' }} />
        </radialGradient>
      </defs>
      <g className="garra-corpo">
        <g className="garra-unhas">
          <path d="M122 172 C106 124 114 86 138 56 C146 96 156 132 166 160 Z" />
          <path d="M176 154 C166 100 178 54 200 20 C222 54 234 100 224 154 Z" />
          <path d="M278 172 C294 124 286 86 262 56 C254 96 244 132 234 160 Z" />
        </g>
        <ellipse className="garra-barriga" cx="200" cy="244" rx="106" ry="98" fill="url(#garraCorpo)" strokeWidth="3" />
        <g className="garra-olhos">
          <ellipse cx="162" cy="232" rx="13" ry="18" />
          <ellipse cx="238" cy="232" rx="13" ry="18" />
        </g>
        <path className="garra-boca" d="M168 284 Q200 300 232 284" fill="none" strokeWidth="6" strokeLinecap="round" />
      </g>
    </svg>
  );
}
