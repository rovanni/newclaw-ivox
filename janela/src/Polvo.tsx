/**
 * O polvo: o desenho provisório do mascote (ADR-043 do NewClaw, D4 revisada em 02/12/2026: um polvo azul, amigável).
 * É um SVG próprio, desenhado aqui; a imagem de referência da operadora é de terceiros e serviu só de ideia, nada dela
 * foi copiado. A arte definitiva (FLUX local, última etapa da ADR) entra no lugar deste arquivo.
 *
 * O corpo é sempre azul (é a identidade do personagem). O estado da tela chega por `data-cor` no pai (`.centro`) e muda
 * a cor das ventosas e do brilho (`--cor-voz`), os olhos, a boca e o balanço dos tentáculos; o volume chega pela
 * variável CSS `--nivel` (0 a 1), escrita pelo `Centro`. O movimento de cada estado é todo CSS (`.polvo` em `estilo.css`).
 */

type Ponto = [number, number];
/** Curva de Bézier cúbica: início, dois pontos de controle e fim, no mesmo espaço do SVG (400 x 400). */
type Curva = [Ponto, Ponto, Ponto, Ponto];

/** Os seis tentáculos, de fora para dentro: os de fora acenam para cima, os de dentro caem na frente. */
const TENTACULOS: Curva[] = [
  [[128, 185], [70, 195], [40, 150], [55, 108]],
  [[150, 215], [105, 260], [70, 285], [62, 338]],
  [[178, 228], [165, 285], [150, 320], [128, 354]],
  [[222, 228], [235, 285], [250, 320], [272, 354]],
  [[250, 215], [295, 260], [330, 285], [338, 338]],
  [[272, 185], [330, 195], [360, 150], [345, 108]],
];

const LARGURA_DO_TENTACULO = 32;
/** Onde, ao longo de cada tentáculo (0 = cabeça, 1 = ponta), ficam as ventosas, e o raio de cada uma. */
const VENTOSAS: [number, number][] = [[0.36, 6.5], [0.55, 5.5], [0.72, 4.6], [0.87, 3.6]];

function pontoNaCurva([a, b, c, d]: Curva, t: number): Ponto {
  const u = 1 - t;
  const f = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t];
  return [f[0] * a[0] + f[1] * b[0] + f[2] * c[0] + f[3] * d[0], f[0] * a[1] + f[1] * b[1] + f[2] * c[1] + f[3] * d[1]];
}

const caminho = ([a, b, c, d]: Curva) => `M${a[0]} ${a[1]} C${b[0]} ${b[1]} ${c[0]} ${c[1]} ${d[0]} ${d[1]}`;

export function Polvo() {
  return (
    <svg viewBox="0 0 400 400" aria-hidden="true" className="polvo">
      <defs>
        <radialGradient id="polvoCabeca" gradientUnits="userSpaceOnUse" cx="165" cy="105" r="170">
          <stop offset="0%" stopColor="#9bdcff" />
          <stop offset="45%" stopColor="#3c9bf5" />
          <stop offset="100%" stopColor="#1b62c9" />
        </radialGradient>
        <linearGradient id="polvoTentaculo" gradientUnits="userSpaceOnUse" x1="0" y1="110" x2="0" y2="360">
          <stop offset="0%" stopColor="#3c9bf5" />
          <stop offset="100%" stopColor="#2677de" />
        </linearGradient>
        <radialGradient id="polvoHalo" cx="50%" cy="50%" r="50%">
          <stop offset="55%" style={{ stopColor: 'var(--cor-voz)' }} stopOpacity=".9" />
          <stop offset="100%" style={{ stopColor: 'var(--cor-voz)' }} stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle className="polvo-halo" cx="200" cy="205" r="175" fill="url(#polvoHalo)" />
      <g className="polvo-corpo">
        <g className="polvo-tentaculos">
          {TENTACULOS.map((c, i) => (
            <path key={i} className="polvo-t" d={caminho(c)} fill="none" stroke="url(#polvoTentaculo)"
              strokeWidth={LARGURA_DO_TENTACULO} strokeLinecap="round" />
          ))}
        </g>
        <g className="polvo-ventosas">
          {TENTACULOS.flatMap((c, i) => VENTOSAS.map(([t, r]) => {
            const [x, y] = pontoNaCurva(c, t);
            return <circle key={`${i}-${t}`} cx={x.toFixed(1)} cy={y.toFixed(1)} r={r} />;
          }))}
        </g>
        <ellipse className="polvo-cabeca" cx="200" cy="150" rx="108" ry="104" fill="url(#polvoCabeca)" />
        <ellipse cx="158" cy="92" rx="40" ry="19" transform="rotate(-24 158 92)" fill="#fff" fillOpacity=".34" />
        <g className="polvo-bochechas"><ellipse cx="127" cy="196" rx="15" ry="9" /><ellipse cx="273" cy="196" rx="15" ry="9" /></g>
        <g className="polvo-olhos">
          <ellipse cx="160" cy="154" rx="27" ry="31" fill="#fff" stroke="#cfe6ff" strokeWidth="2" />
          <ellipse cx="240" cy="154" rx="27" ry="31" fill="#fff" stroke="#cfe6ff" strokeWidth="2" />
          <g className="polvo-pupilas">
            <circle cx="164" cy="160" r="14" fill="#0d2447" /><circle cx="170" cy="153" r="5" fill="#fff" />
            <circle cx="236" cy="160" r="14" fill="#0d2447" /><circle cx="242" cy="153" r="5" fill="#fff" />
          </g>
        </g>
        <path className="polvo-boca" d="M176 200 Q200 224 224 200" fill="none" strokeWidth="6" strokeLinecap="round" />
      </g>
    </svg>
  );
}
