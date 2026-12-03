import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import type { EstadoDaTela } from './estado';
import { carregarPolvo, expressaoDoEstado, GIRO_MAXIMO_DO_OLHO, lerMedidasDoOlho, piscada, suavizar } from './modelo3d';

const ESTADOS: EstadoDaTela[] = ['pronto', 'ouvindo', 'fila', 'pensando', 'falando', 'aprovacao', 'erro'];
const emFrente: [{ yaw: number; pitch: number }, { yaw: number; pitch: number }] = [{ yaw: 0, pitch: 0 }, { yaw: 0, pitch: 0 }];

/**
 * O GLB de verdade, o mesmo que a janela serve, sem as imagens (o Node não decodifica texturas): o teste mexe em ossos,
 * formas de rosto e malhas, e nada disso depende da textura da pele. Tira `images`, `textures` e as referências a elas.
 */
function arquivoDoPolvo(): ArrayBuffer {
  const b = readFileSync(fileURLToPath(new URL('../public/mascote/polvo.glb', import.meta.url)));
  const buf = b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer;
  const n = new DataView(buf).getUint32(12, true);
  const json = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 20, n)));
  delete json.images;
  delete json.textures;
  delete json.samplers;
  for (const m of json.materials) delete m.normalTexture;
  const novo = new TextEncoder().encode(JSON.stringify(json));
  const js = new Uint8Array(novo.length + ((4 - (novo.length % 4)) % 4)).fill(0x20);
  js.set(novo);
  const resto = new Uint8Array(buf, 20 + n + ((4 - (n % 4)) % 4));
  const saida = new Uint8Array(20 + js.length + resto.length);
  const dv = new DataView(saida.buffer);
  dv.setUint32(0, 0x46546c67, true);
  dv.setUint32(4, 2, true);
  dv.setUint32(8, saida.length, true);
  dv.setUint32(12, js.length, true);
  dv.setUint32(16, 0x4e4f534a, true);
  saida.set(js, 20);
  saida.set(resto, 20 + js.length);
  return saida.buffer;
}

/** Roda `quadros` quadros a 60 por segundo e deixa as matrizes do mundo em dia. */
function rodar(polvo: Awaited<ReturnType<typeof carregarPolvo>>, estado: EstadoDaTela, nivel: number, olhar: typeof emFrente, quadros = 90, t0 = 0) {
  for (let i = 0; i < quadros; i++) polvo.animar(t0 + i / 60, 1 / 60, estado, nivel, olhar);
  polvo.raiz.updateMatrixWorld(true);
}

const qMundo = (o: THREE.Object3D) => o.getWorldQuaternion(new THREE.Quaternion());
/** A orientação do osso em relação ao corpo: o giro do olho sozinho, sem o da cabeça. */
const qRelativa = (o: THREE.Object3D, corpo: THREE.Object3D) => qMundo(corpo).invert().multiply(qMundo(o));

describe('expressaoDoEstado (ADR-043)', () => {
  it('todo estado real da janela tem uma expressão, com valores no intervalo', () => {
    for (const e of ESTADOS) {
      const x = expressaoDoEstado(e);
      for (const v of [...x.palpebra, x.sorriso, x.triste, x.atencao, x.salto]) { expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThanOrEqual(1); }
      expect(x.vigor).toBeGreaterThan(0);
      expect(Number.isFinite(x.inclinacao)).toBe(true);
    }
  });

  it('cada estado se distingue pelo rosto, e o erro é dúvida, não outra cor: boca triste e pálpebras meio fechadas', () => {
    expect(expressaoDoEstado('ouvindo').palpebra).toEqual([0, 0]);
    expect(expressaoDoEstado('pronto').palpebra).toEqual([0, 0]);                                 // nunca com cara de sono                                // atento: olhos bem abertos
    expect(expressaoDoEstado('pensando').palpebra[0]).not.toBe(expressaoDoEstado('pensando').palpebra[1]);  // curioso: assimétrico
    expect(expressaoDoEstado('pensando').vigor).toBeGreaterThan(expressaoDoEstado('pronto').vigor);        // tentáculos mais ativos
    expect(expressaoDoEstado('aprovacao').salto).toBe(1);                                         // pede a atenção
    const erro = expressaoDoEstado('erro');
    expect(erro.triste).toBeGreaterThan(0.3);
    expect(erro.palpebra[0]).toBeGreaterThanOrEqual(0.1);   // dúvida visível
    expect(erro.palpebra[0]).toBeLessThanOrEqual(0.2);      // mas nunca cara de sono: o olho segue bem aberto
    expect(Object.keys(erro)).not.toContain('cor');                                               // o azul não muda
  });
});

describe('piscada e suavizar (ADR-043)', () => {
  it('pisca de vez em quando, sem passar de 0 a 1, e fica de olho aberto na maior parte do tempo', () => {
    let fechados = 0;
    let piscou = 0;
    let anterior = 0;
    for (let i = 0; i < 6000; i++) {  // 60 s a 100 quadros por segundo
      const p = piscada(i / 100);
      expect(p).toBeGreaterThanOrEqual(0);
      expect(p).toBeLessThanOrEqual(1);
      if (p > 0.5) fechados++;
      if (anterior === 0 && p > 0) piscou++;
      anterior = p;
    }
    expect(piscou).toBeGreaterThanOrEqual(6);
    expect(piscou).toBeLessThanOrEqual(30);
    expect(fechados / 6000).toBeLessThan(0.1);
    expect(piscada(12.34)).toBe(piscada(12.34));  // determinística
  });

  it('suavizar anda para o alvo sem passar dele e não depende da taxa de quadros', () => {
    expect(suavizar(0, 1, 0, 10)).toBe(0);
    expect(suavizar(0, 1, 100, 10)).toBeCloseTo(1, 9);
    const umPasso = suavizar(0, 1, 0.1, 8);
    const doisPassos = suavizar(suavizar(0, 1, 0.05, 8), 1, 0.05, 8);
    expect(umPasso).toBeCloseTo(doisPassos, 9);
    expect(umPasso).toBeGreaterThan(0);
    expect(umPasso).toBeLessThan(1);
  });
});

describe('o polvo carregado do GLB (ADR-043)', () => {
  it('traz o esqueleto: corpo, olhos, pálpebras e oito tentáculos de seis ossos', async () => {
    const polvo = await carregarPolvo(arquivoDoPolvo());
    for (const nome of ['raiz', 'corpo', 'olho_L', 'olho_R', 'palpebra_L', 'palpebra_R', 't0_0', 't7_5']) expect(polvo.ossos.has(nome), nome).toBe(true);
    expect(polvo.ossos.has('t8_0')).toBe(false);
    expect(polvo.ossos.has('t0_6')).toBe(false);
    const [esq, dir] = polvo.posicoesDosOlhos();
    expect(Math.sign(esq.x)).toBe(-Math.sign(dir.x));  // olhos em lados opostos
    polvo.descartar();
  });

  it('a boca tem as formas de rosto aberta, triste e sorriso, e há malhas de pele, ventosas, olhos e pálpebras', async () => {
    const polvo = await carregarPolvo(arquivoDoPolvo());
    const nomes: string[] = [];
    let boca: THREE.Mesh | null = null;
    polvo.raiz.traverse((o) => { if (o instanceof THREE.Mesh) { nomes.push(o.name); if (o.morphTargetDictionary && 'aberta' in o.morphTargetDictionary) boca = o; } });
    expect(boca).not.toBeNull();
    expect(Object.keys((boca as unknown as THREE.Mesh).morphTargetDictionary!).sort()).toEqual(['aberta', 'sorriso', 'triste']);
    for (const parte of ['Ventosas', 'Globo.L', 'Globo.R', 'Palpebra.L', 'Iris.L', 'Pupila.R']) expect(nomes.some((n) => n.replace(/\./g, '') === parte.replace(/\./g, ''))).toBe(true);
    polvo.descartar();
  });

  it('os olhos giram para onde o olhar manda: a frente do olho aponta para o lado e para cima ou baixo certos', async () => {
    const polvo = await carregarPolvo(arquivoDoPolvo());
    const osso = polvo.ossos.get('olho_L')!;
    polvo.raiz.updateMatrixWorld(true);
    const repouso = qMundo(osso);
    const frente = (): THREE.Vector3 => new THREE.Vector3(0, 0, 1).applyQuaternion(qMundo(osso).multiply(repouso.clone().invert()));

    rodar(polvo, 'pronto', 0, [{ yaw: 0.45, pitch: 0 }, { yaw: 0.45, pitch: 0 }], 120);
    expect(frente().x).toBeGreaterThan(0.3);                        // olha para a direita da tela
    rodar(polvo, 'pronto', 0, [{ yaw: -0.45, pitch: 0 }, { yaw: -0.45, pitch: 0 }], 120);
    expect(frente().x).toBeLessThan(-0.3);
    rodar(polvo, 'pronto', 0, [{ yaw: 0, pitch: 0.4 }, { yaw: 0, pitch: 0.4 }], 120);
    expect(frente().y).toBeLessThan(-0.25);                         // pitch positivo olha para baixo
    rodar(polvo, 'pronto', 0, [{ yaw: 0, pitch: -0.4 }, { yaw: 0, pitch: -0.4 }], 120);
    expect(frente().y).toBeGreaterThan(0.25);
    polvo.descartar();
  });

  it('o giro da pupila tem limite: mesmo com o cursor muito longe, ela não passa do giro máximo, e a cabeça também tem o seu', async () => {
    const polvo = await carregarPolvo(arquivoDoPolvo());
    const osso = polvo.ossos.get('olho_R')!;
    const corpo = polvo.ossos.get('corpo')!;
    polvo.raiz.updateMatrixWorld(true);
    const repouso = qRelativa(osso, corpo);
    const repousoDaCabeca = qMundo(corpo);
    rodar(polvo, 'pronto', 0, [{ yaw: 3, pitch: 0 }, { yaw: 3, pitch: 0 }], 300);
    const giroDoOlho = qRelativa(osso, corpo).angleTo(repouso);
    expect(giroDoOlho).toBeLessThanOrEqual(GIRO_MAXIMO_DO_OLHO + 0.02);
    expect(giroDoOlho).toBeGreaterThan(GIRO_MAXIMO_DO_OLHO - 0.05);
    expect(qMundo(corpo).angleTo(repousoDaCabeca)).toBeLessThan(0.45);  // a cabeça só acompanha um pouco
    polvo.descartar();
  });

  it('as medidas do olho que vêm no GLB batem com a malha, e com o giro máximo a pupila nunca some sob a pele', async () => {
    const polvo = await carregarPolvo(arquivoDoPolvo());
    polvo.raiz.updateMatrixWorld(true);
    const vertices = (nome: string): THREE.Vector3[] => {
      let achado: THREE.Mesh | null = null;
      polvo.raiz.traverse((o) => { if (o instanceof THREE.Mesh && o.name.replace(/\./g, '') === nome) achado = o; });
      expect(achado, nome).not.toBeNull();
      const m = achado as unknown as THREE.Mesh;
      const p = m.geometry.getAttribute('position');
      return Array.from({ length: p.count }, (_, i) => new THREE.Vector3().fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld));
    };
    const media = (vs: THREE.Vector3[]) => vs.reduce((a, v) => a.add(v), new THREE.Vector3()).multiplyScalar(1 / vs.length);
    const pele = vertices('Corpo');
    for (const lado of ['L', 'R'] as const) {
      const md = polvo.medidas[lado];
      const globo = vertices(`Globo${lado}`);
      const centro = media(globo);
      const raio = globo.reduce((a, v) => a + v.distanceTo(centro), 0) / globo.length;
      const iris = vertices(`Iris${lado}`);
      const frente = media(iris).sub(centro).normalize();
      const angulo = (v: THREE.Vector3) => frente.angleTo(v.clone().sub(centro));
      const meiaIris = Math.max(...iris.map(angulo));
      const meiaPupila = Math.max(...vertices(`Pupila${lado}`).map(angulo));
      expect(meiaIris, `íris ${lado}`).toBeCloseTo(md.meiaIris, 2);
      expect(meiaPupila, `pupila ${lado}`).toBeCloseTo(md.meiaPupila, 2);
      // A janela refeita aqui, como o Blender a mede: o que cobre o globo (pele da órbita, fora do globo e perto dele, e
      // as duas pálpebras); em cada lado, o menor ângulo a partir da frente, num setor de ±20 graus.
      const tampas = [
        ...pele.filter((v) => { const d = v.distanceTo(centro); return d >= raio * 0.99 && d <= raio * 1.6; }),
        ...vertices(`Palpebra${lado}`), ...vertices(`PalpebraInf${lado}`),
      ];
      const fora = Math.sign(centro.x);
      const setores = { fora: Math.atan2(0, fora), dentro: Math.atan2(0, -fora), cima: Math.PI / 2, baixo: -Math.PI / 2 };
      for (const [nome, alvo] of Object.entries(setores) as [keyof typeof md.janela, number][]) {
        const noSetor = tampas.filter((v) => {
          const d = Math.atan2(v.y - centro.y, v.x - centro.x) - alvo;
          return Math.abs(Math.atan2(Math.sin(d), Math.cos(d))) <= (20 * Math.PI) / 180;
        });
        const janela = Math.min(...noSetor.map(angulo));
        expect(janela, `janela ${nome} do olho ${lado}`).toBeCloseTo(md.janela[nome], 1);
        expect(meiaPupila + GIRO_MAXIMO_DO_OLHO, `pupila ${lado} + giro, janela ${nome} ${janela.toFixed(3)}`).toBeLessThan(janela);
      }
    }
    polvo.descartar();
  });

  it('a pálpebra fecha com o giro medido no modelo, e os reflexos somem só enquanto ela está fechada', async () => {
    const polvo = await carregarPolvo(arquivoDoPolvo());
    const lid = polvo.ossos.get('palpebra_L')!;
    polvo.raiz.updateMatrixWorld(true);
    const repouso = qMundo(lid);
    expect(polvo.reflexos).toHaveLength(4);
    rodar(polvo, 'ouvindo', 0, emFrente, 60, 0.05);   // entre piscadas: olho aberto, reflexos à vista
    expect(polvo.reflexos.every((r) => r.visible)).toBe(true);
    // Uma piscada: a maior descida chega perto do giro medido, e no fundo dela os reflexos do lado esquerdo somem.
    let maior = 0;
    let escondeuNoFundo = false;
    for (let i = 0; i < 600; i++) {
      polvo.animar(1 + i / 120, 1 / 120, 'ouvindo', 0, emFrente);
      polvo.raiz.updateMatrixWorld(true);
      const descida = qMundo(lid).angleTo(repouso);
      if (descida > maior) { maior = descida; escondeuNoFundo = polvo.reflexos.filter((r) => /^Reflexo\.?L/.test(r.name)).every((r) => !r.visible); }
    }
    expect(maior).toBeGreaterThan(polvo.medidas.L.giroPalpebra * 0.7);
    expect(maior).toBeLessThanOrEqual(polvo.medidas.L.giroPalpebra + 0.01);   // nunca passa do ponto de fechar
    expect(escondeuNoFundo).toBe(true);
    polvo.descartar();
  });

  it('um GLB sem as medidas do olho é recusado com a causa: o giro da pálpebra não é adivinhado', () => {
    expect(() => lerMedidasDoOlho(undefined)).toThrow(/não traz a medida "meia_iris" do olho L/);
    const md = { meia_iris: 0.7, meia_pupila: 0.3, giro_palpebra: 2.4, janela_fora: 1, janela_dentro: 0.6, janela_cima: 0.8, janela_baixo: 0.6 };
    expect(() => lerMedidasDoOlho({ L: md, R: { ...md, giro_palpebra: 'x' } })).toThrow(/"giro_palpebra" do olho R/);
    expect(lerMedidasDoOlho({ L: md, R: md }).R.janela.dentro).toBe(0.6);
  });

  it('o movimento é suave: de um quadro para o outro o olho não salta, nem quando o cursor troca de lado', async () => {
    const polvo = await carregarPolvo(arquivoDoPolvo());
    const osso = polvo.ossos.get('olho_L')!;
    const corpo = polvo.ossos.get('corpo')!;
    let anterior = qRelativa(osso, corpo);
    let maiorSalto = 0;
    for (let i = 0; i < 120; i++) {
      const alvo = i < 60 ? { yaw: 0.5, pitch: 0 } : { yaw: -0.5, pitch: 0 };
      polvo.animar(i / 60, 1 / 60, 'pronto', 0, [alvo, alvo]);
      polvo.raiz.updateMatrixWorld(true);
      const agora = qRelativa(osso, corpo);
      maiorSalto = Math.max(maiorSalto, anterior.angleTo(agora));
      anterior = agora;
    }
    expect(maiorSalto).toBeGreaterThan(0.01);   // mexe de verdade
    expect(maiorSalto).toBeLessThan(0.2);       // rad por quadro: percorre o caminho, não teletransporta
    polvo.descartar();
  });

  it('as pálpebras descem no erro e na dúvida, sobem ao ouvir, e a boca abre com a fala', async () => {
    const polvo = await carregarPolvo(arquivoDoPolvo());
    const lid = polvo.ossos.get('palpebra_L')!;
    polvo.raiz.updateMatrixWorld(true);
    const repouso = qMundo(lid);
    const descida = () => qMundo(lid).angleTo(repouso);
    rodar(polvo, 'ouvindo', 0, emFrente, 60, 0.05);  // entre piscadas
    const aberta = descida();
    rodar(polvo, 'erro', 0, emFrente, 120, 0.05);
    expect(descida()).toBeGreaterThan(aberta + 0.3);

    let boca!: THREE.Mesh;
    polvo.raiz.traverse((o) => { if (o instanceof THREE.Mesh && o.morphTargetDictionary && 'aberta' in o.morphTargetDictionary) boca = o; });
    const i = boca.morphTargetDictionary!.aberta;
    rodar(polvo, 'pronto', 0.9, emFrente, 60);
    expect(boca.morphTargetInfluences![i]).toBeLessThan(0.05);            // só abre quando o estado real é "falando"
    rodar(polvo, 'falando', 0.9, emFrente, 60);
    expect(boca.morphTargetInfluences![i]).toBeGreaterThan(0.5);
    polvo.descartar();
  });

  it('os tentáculos dobram e NÃO torcem: nenhum osso gira em torno do próprio comprimento, e o balanço tem teto', async () => {
    const polvo = await carregarPolvo(arquivoDoPolvo());
    const cadeias: THREE.Object3D[] = [];
    polvo.ossos.forEach((o, nome) => { if (/^t\d_\d$/.test(nome)) cadeias.push(o); });
    expect(cadeias).toHaveLength(48);
    const repouso = new Map(cadeias.map((o) => [o, o.quaternion.clone()]));
    let maiorTorcao = 0;
    let maiorDobra = 0;
    for (const estado of ['pronto', 'pensando', 'aprovacao'] as EstadoDaTela[]) {   // inclui os de maior vigor
      for (let i = 0; i < 360; i++) {
        polvo.animar(i / 60, 1 / 60, estado, 0, emFrente);
        for (const o of cadeias) {
          const rel = repouso.get(o)!.clone().invert().multiply(o.quaternion);     // a mudança, no sistema do próprio osso
          if (rel.w < 0) { rel.x *= -1; rel.y *= -1; rel.z *= -1; rel.w *= -1; }
          maiorTorcao = Math.max(maiorTorcao, Math.abs(2 * Math.atan2(rel.y, rel.w)));  // giro em torno do eixo Y do osso
          maiorDobra = Math.max(maiorDobra, 2 * Math.acos(Math.min(1, rel.w)));
        }
      }
    }
    expect(maiorTorcao).toBeLessThan(1e-6);    // torção: nenhuma
    expect(maiorDobra).toBeGreaterThan(0.02);  // mas mexe de verdade
    expect(maiorDobra).toBeLessThan(0.16);     // e cada osso se dobra pouco (rad): a forma se mantém
    polvo.descartar();
  });

  it('os tentáculos se mexem por conta própria, e mais no pensando do que parado', async () => {
    const polvo = await carregarPolvo(arquivoDoPolvo());
    const ponta = polvo.ossos.get('t3_5')!;
    const percurso = (estado: EstadoDaTela) => {
      rodar(polvo, estado, 0, emFrente, 120, 0);  // acomoda o vigor do estado
      let total = 0;
      let ant = ponta.getWorldPosition(new THREE.Vector3());
      for (let i = 0; i < 240; i++) {
        polvo.animar(2 + i / 60, 1 / 60, estado, 0, emFrente);
        polvo.raiz.updateMatrixWorld(true);
        const p = ponta.getWorldPosition(new THREE.Vector3());
        total += p.distanceTo(ant);
        ant = p;
      }
      return total;
    };
    const parado = percurso('pronto');
    const pensando = percurso('pensando');
    expect(parado).toBeGreaterThan(0.05);
    expect(pensando).toBeGreaterThan(parado * 1.5);
    polvo.descartar();
  });

  it('um GLB sem o esqueleto do polvo é recusado com a causa, sem adivinhar', async () => {
    const json = new TextEncoder().encode(JSON.stringify({ asset: { version: '2.0' }, scenes: [{ nodes: [] }], scene: 0 }) + '   ');
    const cabeca = new DataView(new ArrayBuffer(20));
    cabeca.setUint32(0, 0x46546c67, true);          // "glTF"
    cabeca.setUint32(4, 2, true);
    cabeca.setUint32(8, 20 + json.byteLength, true);
    cabeca.setUint32(12, json.byteLength, true);
    cabeca.setUint32(16, 0x4e4f534a, true);         // "JSON"
    const glb = new Uint8Array(20 + json.byteLength);
    glb.set(new Uint8Array(cabeca.buffer), 0);
    glb.set(json, 20);
    await expect(carregarPolvo(glb.buffer)).rejects.toThrow(/não tem o osso "corpo"/);
  });
});
