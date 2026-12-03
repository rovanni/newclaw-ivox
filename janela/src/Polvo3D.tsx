/**
 * O mascote em 3D (ADR-043 do NewClaw): o polvo azul, um modelo GLB (`modelo3d.ts`) desenhado com WebGL. Os olhos
 * seguem o cursor (`olhar.ts`). O estado da tela (`estado`) e o volume (`nivel`) vêm do `Centro`, o mesmo que alimenta
 * os outros estilos; aqui só se traduz em movimento.
 *
 * O `three` e o modelo são carregados sob demanda, só quando este estilo está na tela. Se o WebGL não existir, o GLB não
 * puder ser lido ou o contexto se perder, a falha é tratada aqui, na camada onde acontece: a janela cai no polvo em SVG
 * (`Polvo.tsx`), o mesmo personagem em 2D, sem ficar com o espaço em branco.
 */
import { useEffect, useRef, useState, type RefObject } from 'react';
import type * as THREE from 'three';
import type { EstadoDaTela } from './estado';
import { direcaoDoOlhar, ouvirCursor, type Cursor, type Olhar } from './olhar';
import { Polvo } from './Polvo';

interface Props {
  estado: EstadoDaTela;
  /** O volume já suavizado (0 a 1), escrito pelo `Centro` a cada quadro. */
  nivel: RefObject<number>;
  economico: boolean;
}

export function Polvo3D({ estado, nivel, economico }: Props) {
  const caixa = useRef<HTMLDivElement>(null);
  const tela = useRef<HTMLCanvasElement>(null);
  const [semWebgl, setSemWebgl] = useState(false);
  const atual = useRef({ estado, economico });
  atual.current = { estado, economico };

  useEffect(() => {
    let cancelado = false;
    let encerrar: () => void = () => undefined;

    (async () => {
      let three: typeof THREE;
      let modelo: typeof import('./modelo3d');
      let sala: typeof import('three/examples/jsm/environments/RoomEnvironment.js');
      try {
        [three, modelo, sala] = await Promise.all([import('three'), import('./modelo3d'), import('three/examples/jsm/environments/RoomEnvironment.js')]);
      } catch { if (!cancelado) setSemWebgl(true); return; }
      if (cancelado || !tela.current || !caixa.current) return;

      let renderer: THREE.WebGLRenderer;
      try {
        renderer = new three.WebGLRenderer({ canvas: tela.current, alpha: true, antialias: true });
      } catch { if (!cancelado) setSemWebgl(true); return; }

      let polvo: Awaited<ReturnType<typeof modelo.carregarPolvo>>;
      try {
        polvo = await modelo.carregarPolvo(modelo.URL_DO_POLVO);
      } catch { renderer.dispose(); if (!cancelado) setSemWebgl(true); return; }
      if (cancelado) { polvo.descartar(); renderer.dispose(); return; }

      renderer.setClearColor(0x000000, 0);
      // Calibrado contra o azul aprovado (conceito #55B1F0, tom 205°), medindo a mediana da pele no canvas: a luz da v3
      // (Neutral 1,25, ambiente 0,22) dava #1072D0, escuro e puxado para o royal; Neutral 1,6 com ambiente 0,9 dava
      // #679DFA (tom 218°). Sem curva de tons, como o "Standard" do estúdio do Blender: #4AB1FF (tom 206°).
      renderer.toneMapping = three.LinearToneMapping;
      renderer.toneMappingExposure = 1.35;
      const cena = new three.Scene();
      // Luz de estúdio suave (reflexos de verdade no verniz e o preenchimento que clareia a pele) mais uma luz principal e
      // um contraluz azulado.
      const gerador = new three.PMREMGenerator(renderer);
      cena.environment = gerador.fromScene(new sala.RoomEnvironment(), 0.04).texture;
      cena.environmentIntensity = 0.9;
      const principal = new three.DirectionalLight(0xfff3e6, 3.2);
      principal.position.set(3, 6, 7);
      const contraluz = new three.DirectionalLight(0x7fc0ff, 1.4);
      contraluz.position.set(-5, 3, -4);
      cena.add(principal, contraluz, polvo.raiz);

      // Enquadra o personagem inteiro: a câmera olha o centro do volume, de frente e um pouco de cima.
      const camera = new three.PerspectiveCamera(30, 1, 0.1, 200);
      const volume = polvo.caixa();
      const centro = volume.getCenter(new three.Vector3());
      const tamanho = volume.getSize(new three.Vector3());
      const enquadrar = () => {
        const aspecto = camera.aspect || 1;
        const meioAlto = tamanho.y / 2 + 0.25;
        const meioLargo = tamanho.x / 2 + 0.25;
        const dv = meioAlto / Math.tan((camera.fov * Math.PI) / 360);
        const dh = meioLargo / (Math.tan((camera.fov * Math.PI) / 360) * aspecto);
        const d = Math.max(dv, dh) + tamanho.z * 0.25;
        camera.position.set(centro.x, centro.y + d * 0.10, centro.z + d);
        camera.lookAt(centro.x, centro.y - tamanho.y * 0.04, centro.z);
        camera.updateProjectionMatrix();
        camera.updateMatrixWorld();
      };

      const ajustar = () => {
        const w = caixa.current?.clientWidth ?? 0;
        const h = caixa.current?.clientHeight ?? 0;
        if (!w || !h) return;
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));  // o mascote é pequeno: acima de 1,5 só gasta composição
        renderer.setSize(w, h, false);
        camera.aspect = w / h;
        enquadrar();
      };
      ajustar();
      const observador = new ResizeObserver(ajustar);
      observador.observe(caixa.current);

      let cursor: Cursor | null = null;
      const pararCursor = ouvirCursor(window, (c) => { cursor = c; });
      // Contexto perdido: para o laço antes de trocar para o SVG. Sem isso, o canvas some e o laço, que segue rodando,
      // lê `tela.current` nulo a cada quadro.
      const perdeu = (ev: Event) => { ev.preventDefault(); encerrar(); setSemWebgl(true); };
      tela.current.addEventListener('webglcontextlost', perdeu);

      let quadro = 0;
      let t = 0;
      let ultimo = performance.now();
      let impar = false;
      const olhos = [{ x: 0, y: 0 }, { x: 0, y: 0 }];
      const alvo = new three.Vector3();

      const passo = (agora: number) => {
        quadro = requestAnimationFrame(passo);
        if (document.hidden) { ultimo = agora; return; }
        const { estado: e, economico: eco } = atual.current;
        // Econômico: um quadro sim, um não (~30 por segundo), com o tempo andando pelo relógio real.
        impar = !impar;
        if (eco && impar) return;
        const dt = Math.min(0.1, (agora - ultimo) / 1000);
        t += dt;
        ultimo = agora;

        const rect = tela.current!.getBoundingClientRect();
        const alcance = Math.max(rect.width, 160);
        const [esq, dir] = polvo.posicoesDosOlhos();
        [esq, dir].forEach((p, i) => {
          alvo.copy(p).project(camera);
          olhos[i] = { x: rect.left + ((alvo.x + 1) / 2) * rect.width, y: rect.top + ((1 - alvo.y) / 2) * rect.height };
        });
        const olhar: [Olhar, Olhar] = [direcaoDoOlhar(cursor, olhos[0], alcance), direcaoDoOlhar(cursor, olhos[1], alcance)];

        polvo.animar(t, dt, e, nivel.current ?? 0, olhar);
        renderer.render(cena, camera);
      };
      quadro = requestAnimationFrame(passo);

      encerrar = () => {
        encerrar = () => undefined;  // só uma vez: a perda do contexto e a saída da tela chamam as duas
        cancelAnimationFrame(quadro);
        observador.disconnect();
        pararCursor();
        tela.current?.removeEventListener('webglcontextlost', perdeu);
        polvo.descartar();
        gerador.dispose();
        renderer.dispose();
      };
      if (cancelado) encerrar();
    })();

    return () => { cancelado = true; encerrar(); };
  }, [nivel]);

  return (
    <div className="polvo3d" ref={caixa}>
      {semWebgl ? <Polvo /> : <><div className="polvo-brilho" /><canvas ref={tela} aria-hidden="true" /></>}
    </div>
  );
}
