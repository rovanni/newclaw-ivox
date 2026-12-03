/**
 * O polvo azul em 3D (ADR-043 do NewClaw, D4 revista em 02/12/2026). O personagem é um modelo GLB feito no Blender
 * (V7, `newclaw-mascote/modelo/polvo_ia.py --tentaculos novos`): cabeça vinda de uma malha por IA, oito tentáculos com
 * ventosas, olhos com íris, pupila e córnea, pálpebras, boca cortada na pele com formas de rosto, esqueleto de 54 ossos e
 * as medidas do olho nos `extras` da cena. Este arquivo carrega o GLB e o anima a partir do estado real da janela.
 *
 * Este é o único arquivo que importa o `three` e o carregador de GLB. A janela o carrega sob demanda (`import()` em
 * `Polvo3D.tsx`), então a janela completa não paga o peso da biblioteca enquanto o mascote não está em uso.
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { EstadoDaTela } from './estado';
import type { Olhar } from './olhar';

/** Onde o GLB é servido (`janela/public/mascote/polvo.glb`, copiado para `dist/` no build). */
export const URL_DO_POLVO = '/mascote/polvo.glb';

// ─── Funções puras: expressão por estado, piscada e suavização ─────────────────────────────────────────────────────

/** Como o rosto e o corpo ficam em cada estado. Tudo de 0 a 1, salvo a inclinação (radianos). */
export interface Expressao {
  /** Quanto cada pálpebra desce sobre o olho (esquerda, direita): 0 aberto, 1 fechado. */
  palpebra: [number, number];
  sorriso: number;
  triste: number;
  /** Inclinação da cabeça de lado (radianos); a curiosidade e a dúvida inclinam. */
  inclinacao: number;
  /** Quanto mais rápidos e amplos os tentáculos se mexem (1 = repouso). */
  vigor: number;
  /** Quanto o corpo avança para o cursor (atenção). */
  atencao: number;
  /** Salto de quem pede a atenção (0 a 1). */
  salto: number;
}

/**
 * A expressão de cada estado REAL da janela (`estadoDaTela`, que sai do motor de voz e do turno do NewClaw): nenhum
 * estado é inventado aqui, só traduzido em rosto. O azul nunca muda: o erro é uma expressão de dúvida, não uma cor.
 */
export function expressaoDoEstado(estado: EstadoDaTela): Expressao {
  switch (estado) {
    case 'ouvindo':   return { palpebra: [0, 0], sorriso: 0.35, triste: 0, inclinacao: 0, vigor: 1.1, atencao: 1, salto: 0 };
    case 'pensando':  return { palpebra: [0.26, 0], sorriso: 0, triste: 0, inclinacao: 0.12, vigor: 2.6, atencao: 0.3, salto: 0 };
    case 'fila':      return { palpebra: [0.05, 0.05], sorriso: 0.2, triste: 0, inclinacao: 0.05, vigor: 1.4, atencao: 0.4, salto: 0 };
    case 'falando':   return { palpebra: [0, 0], sorriso: 0.5, triste: 0, inclinacao: 0, vigor: 1.5, atencao: 0.6, salto: 0 };
    case 'aprovacao': return { palpebra: [0, 0], sorriso: 0, triste: 0, inclinacao: -0.1, vigor: 2.2, atencao: 1, salto: 1 };
    case 'erro':      return { palpebra: [0.14, 0.14], sorriso: 0, triste: 0.40, inclinacao: 0.08, vigor: 0.6, atencao: 0, salto: 0 };
    default:          return { palpebra: [0, 0], sorriso: 0.55, triste: 0, inclinacao: 0, vigor: 1, atencao: 0.2, salto: 0 };  // pronto: relaxado
  }
}

/** A piscada em `t` segundos: de 0 (aberto) a 1 (fechado). Determinística: várias por minuto, em instantes irregulares. */
export function piscada(t: number): number {
  const faixa = Math.floor(t / 1.7);
  const r = Math.abs(Math.sin(faixa * 12.9898) * 43758.5453) % 1;
  if (r > 0.42) return 0;
  const inicio = faixa * 1.7 + r * 1.2;
  const p = (t - inicio) / 0.16;
  return p >= 0 && p <= 1 ? Math.sin(Math.PI * p) : 0;
}

/** Suavização que não depende da taxa de quadros: anda para o alvo, mais rápido com `taxa` maior (por segundo). */
export function suavizar(atual: number, alvo: number, dt: number, taxa: number): number {
  return atual + (alvo - atual) * (1 - Math.exp(-taxa * Math.max(0, dt)));
}

/**
 * Quanto, no máximo, a pupila gira. No modelo a pele já cobre um pouco da íris em repouso (o visual aprovado); o que não
 * pode acontecer é a pupila sumir sob a pele: meia abertura da pupila + este giro < a menor janela medida no modelo (há
 * teste que confere com as medidas do GLB).
 */
export const GIRO_MAXIMO_DO_OLHO = 0.30;

/** Medidas de um olho, tiradas da malha no Blender (`medir_olho` do `polvo_ia.py`), em radianos. */
export interface MedidasDoOlho {
  /** Meia abertura da íris e da pupila em torno da frente do olho. */
  meiaIris: number;
  meiaPupila: number;
  /** Quanto a pálpebra de cima gira em torno de X para ir de aberta a fechada. */
  giroPalpebra: number;
  /** O ângulo, a partir da frente do olho, em que a pele ou a pálpebra começa a cobrir o globo, em cada lado. */
  janela: { fora: number; dentro: number; cima: number; baixo: number };
}

/**
 * Lê as medidas dos dois olhos dos `extras` da cena do GLB (`medidas_do_olho`). Medida ausente é falha: a janela não
 * adivinha quanto a pálpebra gira (um giro errado a faz passar do ponto ou não fechar).
 */
export function lerMedidasDoOlho(extras: unknown): { L: MedidasDoOlho; R: MedidasDoOlho } {
  const lado = (l: 'L' | 'R'): MedidasDoOlho => {
    const m = (extras as Record<string, Record<string, unknown> | undefined> | undefined)?.[l];
    const n = (campo: string): number => {
      const v = m?.[campo];
      if (typeof v !== 'number' || !Number.isFinite(v)) throw new Error(`o modelo do polvo não traz a medida "${campo}" do olho ${l} (extras medidas_do_olho)`);
      return v;
    };
    return {
      meiaIris: n('meia_iris'),
      meiaPupila: n('meia_pupila'),
      giroPalpebra: n('giro_palpebra'),
      janela: { fora: n('janela_fora'), dentro: n('janela_dentro'), cima: n('janela_cima'), baixo: n('janela_baixo') },
    };
  };
  return { L: lado('L'), R: lado('R') };
}

/** A partir de quanto a pálpebra fechada esconde os reflexos de luz (eles ficam fixos na frente do olho). */
export const PALPEBRA_QUE_ESCONDE_O_REFLEXO = 0.5;

// ─── O polvo carregado ─────────────────────────────────────────────────────────────────────────────────────────────

export interface Polvo3D {
  raiz: THREE.Object3D;
  /** Os ossos de cada olho, para o teste e para quem precisa saber onde estão. */
  ossos: Map<string, THREE.Object3D>;
  /** As medidas de cada olho que vieram no GLB. */
  medidas: { L: MedidasDoOlho; R: MedidasDoOlho };
  /** Os reflexos de luz dos olhos (escondidos quando a pálpebra fecha). */
  reflexos: THREE.Object3D[];
  /** Os dois olhos no espaço do mundo, para a página projetar na tela e calcular para onde cada um olha. */
  posicoesDosOlhos(): [THREE.Vector3, THREE.Vector3];
  /** O volume do conjunto, para enquadrar a câmera. */
  caixa(): THREE.Box3;
  /** Um quadro: o relógio `t` e o passo `dt` em segundos, o estado da tela, o volume (0 a 1) e o giro de cada olho. */
  animar(t: number, dt: number, estado: EstadoDaTela, nivel: number, olhar: [Olhar, Olhar]): void;
  descartar(): void;
}

/** Um osso que gira por rotações dadas no espaço do mundo, somadas ao repouso (a orientação dos ossos vem do Blender). */
class Osso {
  readonly q0: THREE.Quaternion;
  readonly paiMundo = new THREE.Quaternion();
  private readonly delta = new THREE.Quaternion();
  constructor(readonly objeto: THREE.Object3D) {
    this.q0 = objeto.quaternion.clone();
  }
  /** Guarda a orientação do pai no repouso (chamado uma vez, com as matrizes do mundo em dia). */
  fixarRepouso(): void {
    this.objeto.parent?.getWorldQuaternion(this.paiMundo);
  }
  /** `giro` é uma rotação do mundo: vira uma rotação local do osso, aplicada sobre o repouso. */
  girar(giro: THREE.Quaternion): void {
    this.delta.copy(this.paiMundo).invert().multiply(giro).multiply(this.paiMundo);
    this.objeto.quaternion.copy(this.delta).multiply(this.q0);
  }
  /**
   * Dobra o osso em torno dos eixos X e Z do próprio osso. O eixo Y de um osso do Blender corre ao longo dele (o filho
   * está em (0, comprimento, 0)): girar em Y TORCE o tentáculo, e é isso que o fazia perder a proporção. Aqui nunca há giro
   * em Y.
   */
  dobrar(emX: number, emZ: number): void {
    // Um giro em torno de um eixo do plano XZ (nunca com componente em Y): torção exatamente zero.
    const angulo = Math.hypot(emX, emZ);
    if (angulo < 1e-9) { this.objeto.quaternion.copy(this.q0); return; }
    this.eixo.set(emX / angulo, 0, emZ / angulo);
    this.objeto.quaternion.copy(this.q0).multiply(this.dobra.setFromAxisAngle(this.eixo, angulo));
  }
  private readonly dobra = new THREE.Quaternion();
  private readonly eixo = new THREE.Vector3();
}

const EIXO_X = new THREE.Vector3(1, 0, 0);
const EIXO_Y = new THREE.Vector3(0, 1, 0);
const EIXO_Z = new THREE.Vector3(0, 0, 1);

export async function carregarPolvo(fonte: string | ArrayBuffer): Promise<Polvo3D> {
  const carregador = new GLTFLoader();
  const gltf = typeof fonte === 'string' ? await carregador.loadAsync(fonte) : await carregador.parseAsync(fonte, '');
  const raiz = gltf.scene;
  raiz.updateMatrixWorld(true);

  const ossos = new Map<string, THREE.Object3D>();
  raiz.traverse((o) => { if (o.name) ossos.set(o.name, o); });
  const exige = (nome: string) => {
    const o = ossos.get(nome);
    if (!o) throw new Error(`o modelo do polvo não tem o osso "${nome}"`);
    return new Osso(o);
  };
  // Os reflexos ficam presos ao corpo (a luz não gira com o olho): por cima da pálpebra fechada eles virariam pontinhos
  // brancos no meio da piscada. Nome no GLB: "Reflexo.L.a"; o carregador do three tira os pontos.
  const reflexos: { objeto: THREE.Object3D; lado: 'L' | 'R' }[] = [];
  raiz.traverse((o) => { const m = /^Reflexo\.?([LR])/.exec(o.name); if (m && o instanceof THREE.Mesh) reflexos.push({ objeto: o, lado: m[1] as 'L' | 'R' }); });
  const corpo = exige('corpo');
  // Os nomes dos ossos não levam ponto: o carregador do three tira os pontos dos nomes dos nós.
  const olhoEsq = exige('olho_L');
  const olhoDir = exige('olho_R');
  const palpebraEsq = exige('palpebra_L');
  const palpebraDir = exige('palpebra_R');
  const tentaculos: Osso[][] = [];
  for (let j = 0; ossos.has(`t${j}_0`); j++) {
    const cadeia: Osso[] = [];
    for (let k = 0; ossos.has(`t${j}_${k}`); k++) cadeia.push(exige(`t${j}_${k}`));
    tentaculos.push(cadeia);
  }
  const medidas = lerMedidasDoOlho(raiz.userData?.medidas_do_olho);
  const todos = [corpo, olhoEsq, olhoDir, palpebraEsq, palpebraDir, ...tentaculos.flat()];
  todos.forEach((o) => o.fixarRepouso());

  // As formas de rosto da boca (aberta, triste, sorriso): índice de cada uma nos alvos de morfose.
  const bocas: THREE.Mesh[] = [];
  raiz.traverse((o) => { if (o instanceof THREE.Mesh && o.morphTargetDictionary && 'aberta' in o.morphTargetDictionary) bocas.push(o); });

  const caixaDoModelo = new THREE.Box3().setFromObject(raiz);
  const mundoEsq = new THREE.Vector3();
  const mundoDir = new THREE.Vector3();
  const qa = new THREE.Quaternion();
  const qb = new THREE.Quaternion();
  const qc = new THREE.Quaternion();

  // Estado suave do corpo e do rosto (seguem o alvo sem solavancos).
  const s = { yaw: 0, pitch: 0, yawEsq: 0, pitchEsq: 0, yawDir: 0, pitchDir: 0, palEsq: 0, palDir: 0, sorriso: 0, triste: 0, aberta: 0, inclinacao: 0, vigor: 1, atencao: 0, salto: 0 };

  const poe = (alvo: THREE.Quaternion, eixo: THREE.Vector3, angulo: number) => alvo.setFromAxisAngle(eixo, angulo);

  return {
    raiz,
    ossos,
    medidas,
    reflexos: reflexos.map((r) => r.objeto),
    posicoesDosOlhos() {
      raiz.updateMatrixWorld(true);
      olhoEsq.objeto.getWorldPosition(mundoEsq);
      olhoDir.objeto.getWorldPosition(mundoDir);
      return [mundoEsq, mundoDir];
    },
    caixa: () => caixaDoModelo,
    animar(t, dt, estado, nivel, olhar) {
      const e = expressaoDoEstado(estado);
      const pisca = piscada(t);
      // Alvos suaves: o olho é rápido; a cabeça, devagar; o rosto, no meio.
      s.yawEsq = suavizar(s.yawEsq, THREE.MathUtils.clamp(olhar[0].yaw, -GIRO_MAXIMO_DO_OLHO, GIRO_MAXIMO_DO_OLHO), dt, 12);
      s.pitchEsq = suavizar(s.pitchEsq, THREE.MathUtils.clamp(olhar[0].pitch, -GIRO_MAXIMO_DO_OLHO, GIRO_MAXIMO_DO_OLHO), dt, 12);
      s.yawDir = suavizar(s.yawDir, THREE.MathUtils.clamp(olhar[1].yaw, -GIRO_MAXIMO_DO_OLHO, GIRO_MAXIMO_DO_OLHO), dt, 12);
      s.pitchDir = suavizar(s.pitchDir, THREE.MathUtils.clamp(olhar[1].pitch, -GIRO_MAXIMO_DO_OLHO, GIRO_MAXIMO_DO_OLHO), dt, 12);
      const yawMedio = (olhar[0].yaw + olhar[1].yaw) / 2;
      const pitchMedio = (olhar[0].pitch + olhar[1].pitch) / 2;
      // A cabeça acompanha pouco e tem limite: o movimento principal é da pupila.
      const limiteDaCabeca = 0.16;
      s.yaw = suavizar(s.yaw, THREE.MathUtils.clamp(yawMedio * (0.22 + 0.2 * e.atencao), -limiteDaCabeca, limiteDaCabeca), dt, 3.2);
      s.pitch = suavizar(s.pitch, THREE.MathUtils.clamp(pitchMedio * (0.14 + 0.16 * e.atencao), -limiteDaCabeca, limiteDaCabeca), dt, 3.2);
      s.palEsq = suavizar(s.palEsq, Math.max(e.palpebra[0], pisca), dt, pisca > 0 ? 40 : 7);
      s.palDir = suavizar(s.palDir, Math.max(e.palpebra[1], pisca), dt, pisca > 0 ? 40 : 7);
      s.sorriso = suavizar(s.sorriso, e.sorriso, dt, 5);
      s.triste = suavizar(s.triste, e.triste, dt, 5);
      s.aberta = suavizar(s.aberta, estado === 'falando' ? Math.min(1, nivel * 1.6) : 0, dt, 22);
      s.inclinacao = suavizar(s.inclinacao, e.inclinacao, dt, 3);
      s.vigor = suavizar(s.vigor, e.vigor, dt, 2.5);
      s.atencao = suavizar(s.atencao, e.atencao, dt, 3);
      s.salto = suavizar(s.salto, e.salto, dt, 8);

      // Os olhos: o movimento principal. Rotação do mundo: guinada (para os lados) e arfada (para cima e para baixo).
      for (const [osso, yaw, pitch] of [[olhoEsq, s.yawEsq, s.pitchEsq], [olhoDir, s.yawDir, s.pitchDir]] as const) {
        osso.girar(qa.copy(poe(qb, EIXO_Y, yaw)).multiply(poe(qc, EIXO_X, pitch)));
      }
      // As pálpebras: descem em torno do eixo X, por cima do olho (a pálpebra aberta já fica levantada no modelo), até o
      // giro medido no modelo.
      palpebraEsq.girar(poe(qa, EIXO_X, s.palEsq * medidas.L.giroPalpebra));
      palpebraDir.girar(poe(qa, EIXO_X, s.palDir * medidas.R.giroPalpebra));
      for (const r of reflexos) r.objeto.visible = (r.lado === 'L' ? s.palEsq : s.palDir) < PALPEBRA_QUE_ESCONDE_O_REFLEXO;

      // O corpo: respira, vira um pouco para o cursor, inclina de lado e salta quando pede atenção.
      const respiracao = Math.sin(t * 1.7) * 0.012;
      corpo.girar(qa.copy(poe(qb, EIXO_Y, s.yaw)).multiply(poe(qc, EIXO_X, s.pitch + respiracao)).multiply(poe(qb, EIXO_Z, s.inclinacao + Math.sin(t * 0.6) * 0.015)));
      raiz.position.y = Math.sin(t * 1.3) * 0.05 + Math.abs(Math.sin(t * 5)) * 0.16 * s.salto;  // flutua (sobe e desce devagar); o salto é no mundo (Y para cima), não no osso

      // Os tentáculos: cada um balança por conta própria, em fase e velocidade próprias, numa onda que corre da raiz à
      // ponta. O vigor do estado acelera a onda, mas a amplitude tem teto: tentáculo que se dobra demais perde a forma.
      const amplitude = Math.min(s.vigor, 1.5);
      tentaculos.forEach((cadeia, j) => {
        const fase = j * 1.9;
        const vel = (0.55 + 0.07 * j) * s.vigor;
        cadeia.forEach((osso, k) => {
          if (k === 0) return;  // a raiz fica presa ao corpo
          const peso = k / (cadeia.length - 1);
          osso.dobrar(
            Math.sin(t * vel * 2 + fase + k * 0.7) * 0.05 * peso * amplitude,
            Math.cos(t * vel * 1.7 + fase * 0.7 + k * 0.55) * 0.06 * peso * amplitude,
          );
        });
      });

      // A boca: sorriso, tristeza e abertura (a fala) como formas de rosto.
      for (const boca of bocas) {
        const d = boca.morphTargetDictionary!;
        const infl = boca.morphTargetInfluences!;
        infl[d.aberta] = s.aberta;
        infl[d.triste] = s.triste;
        infl[d.sorriso] = s.sorriso * (1 - s.aberta * 0.6);
      }
    },
    descartar() {
      raiz.traverse((o) => {
        if (o instanceof THREE.Mesh) {
          o.geometry.dispose();
          for (const m of Array.isArray(o.material) ? o.material : [o.material]) m.dispose();
        }
      });
    },
  };
}
