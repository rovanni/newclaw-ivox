/**
 * O modelo 3D do polvo (ADR-043 do NewClaw, D4 revista em 02/12/2026: um polvo azul, amigável, em 3D, com olhos que
 * seguem o mouse). Tudo é gerado por código, com formas simples (esfera, tubos afunilados, esferas achatadas), sem
 * nenhum modelo, textura ou imagem de terceiros; as imagens de referência da operadora serviram só de ideia.
 *
 * Este arquivo é o único que importa o `three`. A janela o carrega sob demanda (`import()` em `Polvo3D.tsx`), então a
 * janela completa não paga o peso da biblioteca enquanto o mascote não está em uso.
 */
import * as THREE from 'three';
import type { EstadoDaTela } from './estado';
import type { Olhar } from './olhar';

const AZUL = new THREE.Color(0x3b95f0);
const CINZA = new THREE.Color(0x8a97a8);
const ANGULOS_DOS_TENTACULOS = [-152, -114, -76, -38, 38, 76, 114, 152].map((g) => (g * Math.PI) / 180);
const CENTRO_DA_CABECA = new THREE.Vector3(0, 0.55, 0);

/**
 * Um tubo ao longo de `curva`, com o raio indo de `raio0` a `raio1`. O `TubeGeometry` do three não afunila, e um
 * tentáculo precisa terminar fino. Devolve as posições e as normais por anel; `aoLongo` e `aoRedor` são as divisões.
 */
export function tuboAfunilado(curva: THREE.Curve<THREE.Vector3>, aoLongo: number, aoRedor: number, raio0: number, raio1: number): THREE.BufferGeometry {
  const quadros = curva.computeFrenetFrames(aoLongo, false);
  const posicoes: number[] = [];
  const normais: number[] = [];
  const indices: number[] = [];
  const ponto = new THREE.Vector3();
  for (let i = 0; i <= aoLongo; i++) {
    const t = i / aoLongo;
    curva.getPointAt(t, ponto);
    const raio = raio0 + (raio1 - raio0) * Math.pow(t, 0.85);
    const n = quadros.normals[i];
    const b = quadros.binormals[i];
    for (let j = 0; j <= aoRedor; j++) {
      const a = (j / aoRedor) * Math.PI * 2;
      const c = Math.cos(a);
      const s = Math.sin(a);
      const nx = c * n.x + s * b.x;
      const ny = c * n.y + s * b.y;
      const nz = c * n.z + s * b.z;
      posicoes.push(ponto.x + raio * nx, ponto.y + raio * ny, ponto.z + raio * nz);
      normais.push(nx, ny, nz);
    }
  }
  const lado = aoRedor + 1;
  for (let i = 0; i < aoLongo; i++) {
    for (let j = 0; j < aoRedor; j++) {
      const a = i * lado + j;
      const b = (i + 1) * lado + j;
      indices.push(a, a + 1, b, b, a + 1, b + 1);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(posicoes, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normais, 3));
  geo.setIndex(indices);
  return geo;
}

export interface Polvo3D {
  raiz: THREE.Group;
  /** Os grupos dos dois olhos (esquerdo, direito); o giro de cada um vem de `animar`. */
  olhos: [THREE.Group, THREE.Group];
  /** Os dois olhos no espaço do mundo, para a página projetar na tela e calcular para onde cada um olha. */
  posicoesDosOlhos(): [THREE.Vector3, THREE.Vector3];
  /** Cor das ventosas e do brilho, a do estado (`--cor-voz`). Cor que o three não entende é ignorada. */
  definirCorDoEstado(css: string): void;
  /** Um quadro: `t` em segundos, o estado da tela, o volume (0 a 1) e o giro de cada olho. */
  animar(t: number, estado: EstadoDaTela, nivel: number, olho: [Olhar, Olhar]): void;
  descartar(): void;
}

function materiais() {
  return {
    corpo: new THREE.MeshPhysicalMaterial({ color: AZUL.clone(), roughness: 0.34, clearcoat: 0.9, clearcoatRoughness: 0.22 }),
    ventosa: new THREE.MeshStandardMaterial({ color: 0x4fe0ff, roughness: 0.38 }),
    branco: new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.05 }),
    iris: new THREE.MeshStandardMaterial({ color: 0x9a5a2a, roughness: 0.3 }),
    pupila: new THREE.MeshStandardMaterial({ color: 0x0b1a33, roughness: 0.2 }),
    brilho: new THREE.MeshBasicMaterial({ color: 0xffffff }),
    bochecha: new THREE.MeshStandardMaterial({ color: 0xff8fa8, roughness: 0.6, transparent: true, opacity: 0.55 }),
    boca: new THREE.MeshStandardMaterial({ color: 0x0f3d7a, roughness: 0.5 }),
  };
}

type Materiais = ReturnType<typeof materiais>;

/** Ventosas ao longo de um tubo, do lado de `direcao(ponto)`, como uma `InstancedMesh` (um só desenho por trecho). */
function ventosas(curva: THREE.Curve<THREE.Vector3>, de: number, ate: number, n: number, raio0: number, raio1: number,
  direcao: (p: THREE.Vector3) => THREE.Vector3, geo: THREE.SphereGeometry, mat: THREE.Material): THREE.InstancedMesh {
  const malha = new THREE.InstancedMesh(geo, mat, n);
  const p = new THREE.Vector3();
  const q = new THREE.Quaternion();
  const m = new THREE.Matrix4();
  const cima = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < n; i++) {
    const t = n === 1 ? de : de + ((ate - de) * i) / (n - 1);
    curva.getPointAt(t, p);
    const raio = raio0 + (raio1 - raio0) * Math.pow(t, 0.85);
    const d = direcao(p).normalize();
    const s = raio * 0.45;
    q.setFromUnitVectors(cima, d);
    m.compose(p.clone().addScaledVector(d, raio * 0.8), q, new THREE.Vector3(s, s * 0.4, s));
    malha.setMatrixAt(i, m);
  }
  malha.instanceMatrix.needsUpdate = true;
  return malha;
}

function tentaculo(theta: number, i: number, mat: Materiais, geoVentosa: THREE.SphereGeometry, descarte: THREE.BufferGeometry[]): THREE.Group {
  const o = new THREE.Vector3(Math.sin(theta), 0, Math.cos(theta));
  const cima = new THREE.Vector3(0, 1, 0);
  const P = (adiante: number, y: number) => o.clone().multiplyScalar(adiante).add(new THREE.Vector3(0, y, 0));
  // Os da frente ficam mais curtos e mais baixos; os dos lados e de trás, mais longos e mais altos, para o leque se abrir.
  const frente = Math.max(0, Math.cos(theta));
  const alcance = 2.35 - 0.7 * frente + 0.16 * Math.cos(i * 1.7);
  const yPonta = -0.5 - 0.5 * frente;
  const principal = new THREE.CatmullRomCurve3([P(0, 0), P(0.65 + 0.2 * (1 - frente), -0.32), P(1.45, yPonta * 0.8), P(alcance, yPonta)], false, 'centripetal');
  const fim = P(alcance, yPonta);
  // A ponta enrola para cima, uma espiral cujo raio encolhe (como nos polvos de brinquedo).
  const r0 = 0.36 + 0.06 * Math.sin(i * 2.1);
  const centro = fim.clone().addScaledVector(cima, r0);
  const enrolado: THREE.Vector3[] = [];
  const voltas = 1.55 * Math.PI;
  for (let k = 0; k <= 18; k++) {
    const a = -Math.PI / 2 + (voltas * k) / 18;
    const r = r0 * (1 - 0.72 * (k / 18));
    enrolado.push(centro.clone().addScaledVector(o, r * Math.cos(a)).addScaledVector(cima, r * Math.sin(a)));
  }
  const ponta = new THREE.CatmullRomCurve3(enrolado, false, 'centripetal');

  const grupo = new THREE.Group();
  const g1 = tuboAfunilado(principal, 56, 14, 0.28, 0.16);
  const g2 = tuboAfunilado(ponta, 44, 12, 0.16, 0.04);
  const gJunta = new THREE.SphereGeometry(0.16, 16, 12);
  const gPonta = new THREE.SphereGeometry(0.04, 10, 8);
  descarte.push(g1, g2, gJunta, gPonta);
  grupo.add(new THREE.Mesh(g1, mat.corpo), new THREE.Mesh(g2, mat.corpo));
  const junta = new THREE.Mesh(gJunta, mat.corpo);
  junta.position.copy(fim);
  const pontaMalha = new THREE.Mesh(gPonta, mat.corpo);
  pontaMalha.position.copy(enrolado[enrolado.length - 1]);
  grupo.add(junta, pontaMalha);
  // Ventosas: no trecho de baixo, para baixo; no enrolado, para o centro da espiral.
  grupo.add(ventosas(principal, 0.22, 0.95, 6, 0.28, 0.16, () => new THREE.Vector3(0, -1, 0.7), geoVentosa, mat.ventosa));
  grupo.add(ventosas(ponta, 0.06, 0.92, 7, 0.16, 0.04, (p) => centro.clone().sub(p), geoVentosa, mat.ventosa));
  grupo.position.set(0.5 * Math.sin(theta), 0.05, 0.5 * Math.cos(theta));
  return grupo;
}

function olho(lado: 1 | -1, mat: Materiais, descarte: THREE.BufferGeometry[]): THREE.Group {
  const grupo = new THREE.Group();
  const R = 0.27;
  const esfera = new THREE.SphereGeometry(R, 32, 24);
  // Calotas viradas para +z: a íris, a pupila e o reflexo.
  const iris = new THREE.SphereGeometry(R * 1.01, 32, 16, 0, Math.PI * 2, 0, 0.62);
  const pupila = new THREE.SphereGeometry(R * 1.02, 32, 16, 0, Math.PI * 2, 0, 0.34);
  const reflexo = new THREE.SphereGeometry(0.045, 12, 10);
  descarte.push(esfera, iris, pupila, reflexo);
  grupo.add(new THREE.Mesh(esfera, mat.branco));
  const virar = (m: THREE.Mesh) => { m.rotation.x = Math.PI / 2; return m; };
  grupo.add(virar(new THREE.Mesh(iris, mat.iris)), virar(new THREE.Mesh(pupila, mat.pupila)));
  const r = new THREE.Mesh(reflexo, mat.brilho);
  r.position.set(0.085, 0.09, R * 0.93);
  grupo.add(r);
  grupo.position.set(0.4 * lado, CENTRO_DA_CABECA.y + 0.1, 0.8);
  return grupo;
}

export function criarPolvo(): Polvo3D {
  const mat = materiais();
  const descarte: THREE.BufferGeometry[] = [];
  const raiz = new THREE.Group();
  const corpo = new THREE.Group();
  raiz.add(corpo);

  const cabeca = new THREE.SphereGeometry(1, 56, 40);
  descarte.push(cabeca);
  const malhaCabeca = new THREE.Mesh(cabeca, mat.corpo);
  malhaCabeca.position.copy(CENTRO_DA_CABECA);
  malhaCabeca.scale.set(1.02, 1.04, 0.97);
  corpo.add(malhaCabeca);

  const geoVentosa = new THREE.SphereGeometry(1, 12, 8);
  descarte.push(geoVentosa);
  const tentaculos = ANGULOS_DOS_TENTACULOS.map((a, i) => tentaculo(a, i, mat, geoVentosa, descarte));
  tentaculos.forEach((t) => corpo.add(t));

  const olhoEsq = olho(-1, mat, descarte);
  const olhoDir = olho(1, mat, descarte);
  corpo.add(olhoEsq, olhoDir);

  const geoBochecha = new THREE.SphereGeometry(0.15, 16, 12);
  descarte.push(geoBochecha);
  for (const lado of [-1, 1] as const) {
    const b = new THREE.Mesh(geoBochecha, mat.bochecha);
    b.position.set(0.68 * lado, CENTRO_DA_CABECA.y - 0.18, 0.66);
    b.rotation.y = 0.75 * lado;
    b.scale.set(1.1, 0.62, 0.35);
    corpo.add(b);
  }

  const geoBoca = new THREE.TorusGeometry(0.15, 0.026, 10, 28, Math.PI);
  descarte.push(geoBoca);
  const boca = new THREE.Mesh(geoBoca, mat.boca);
  boca.position.set(0, CENTRO_DA_CABECA.y - 0.28, 0.93);
  boca.rotation.z = Math.PI;  // o arco do torus é de cima; virado, vira sorriso
  corpo.add(boca);

  let cinza = 0;
  const cor = new THREE.Color();
  const mundo = [new THREE.Vector3(), new THREE.Vector3()] as [THREE.Vector3, THREE.Vector3];

  return {
    raiz,
    olhos: [olhoEsq, olhoDir],
    posicoesDosOlhos() {
      raiz.updateMatrixWorld(true);
      olhoEsq.getWorldPosition(mundo[0]);
      olhoDir.getWorldPosition(mundo[1]);
      return mundo;
    },
    definirCorDoEstado(css) {
      try { mat.ventosa.color.set(css); } catch { /* cor desconhecida: fica a anterior */ }
    },
    animar(t, estado, nivel, olhar) {
      const erro = estado === 'erro';
      const vel = estado === 'pensando' ? 3.2 : estado === 'aprovacao' ? 4.6 : 1.2;
      tentaculos.forEach((g, i) => {
        g.rotation.z = erro ? 0 : Math.sin(t * vel + i * 0.9) * 0.05;
        g.rotation.x = erro ? 0 : Math.cos(t * vel * 0.8 + i * 1.3) * 0.05;
      });
      const respira = 1 + 0.014 * Math.sin(t * 1.6) + nivel * 0.05;
      corpo.scale.setScalar(respira);
      const salto = estado === 'aprovacao' ? Math.abs(Math.sin(t * 4.6)) * 0.22 : 0;
      corpo.position.y = (erro ? -0.14 : 0) + salto;
      // A cabeça acompanha um pouco o olhar; os olhos fazem o resto.
      const yaw = (olhar[0].yaw + olhar[1].yaw) / 2;
      const pitch = (olhar[0].pitch + olhar[1].pitch) / 2;
      corpo.rotation.y += (yaw * 0.28 - corpo.rotation.y) * 0.12;
      corpo.rotation.x += (pitch * 0.16 - corpo.rotation.x) * 0.12;
      olhoEsq.rotation.set(olhar[0].pitch, olhar[0].yaw, 0);
      olhoDir.rotation.set(olhar[1].pitch, olhar[1].yaw, 0);
      const pisca = Math.sin(t * 1.25) > 0.985 ? 0.12 : 1;
      const abertos = (erro ? 0.62 : estado === 'ouvindo' ? 1.1 : 1) * pisca;
      olhoEsq.scale.set(1, abertos, 1);
      olhoDir.scale.set(1, abertos, 1);
      boca.scale.y = erro ? 1 : 1 + nivel * 2.2;
      boca.rotation.z = erro ? 0 : Math.PI;
      boca.position.y = CENTRO_DA_CABECA.y - (erro ? 0.4 : 0.28);
      cinza += ((erro ? 1 : 0) - cinza) * 0.1;
      cor.copy(AZUL).lerp(CINZA, cinza);
      mat.corpo.color.copy(cor);
    },
    descartar() {
      descarte.forEach((g) => g.dispose());
      Object.values(mat).forEach((m) => m.dispose());
    },
  };
}
