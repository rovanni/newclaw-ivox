/**
 * O mascote em 3D (ADR-043 do NewClaw): um polvo azul feito por código (`modelo3d.ts`) e desenhado com WebGL. Os olhos
 * seguem o cursor (`olhar.ts`). O estado da tela (`estado`) e o volume (`nivel`) vêm do `Centro`, o mesmo que alimenta
 * os outros estilos; aqui só se traduz em movimento.
 *
 * O `three` e o modelo são carregados sob demanda, só quando este estilo está na tela. Se o WebGL não existir (ou o
 * contexto se perder), a falha é tratada aqui, na camada onde acontece: a janela cai no polvo em SVG (`Polvo.tsx`), que
 * é o mesmo personagem em 2D, sem ficar com o espaço em branco.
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
      try {
        [three, modelo] = await Promise.all([import('three'), import('./modelo3d')]);
      } catch { if (!cancelado) setSemWebgl(true); return; }
      if (cancelado || !tela.current || !caixa.current) return;

      let renderer: THREE.WebGLRenderer;
      try {
        renderer = new three.WebGLRenderer({ canvas: tela.current, alpha: true, antialias: true });
      } catch { if (!cancelado) setSemWebgl(true); return; }

      renderer.setClearColor(0x000000, 0);
      const cena = new three.Scene();
      const camera = new three.PerspectiveCamera(35, 1, 0.1, 60);
      camera.position.set(0, 0.6, 9.8);
      camera.lookAt(0, -0.15, 0);
      camera.updateMatrixWorld();
      cena.add(new three.HemisphereLight(0xe3f3ff, 0x2a5fb0, 1.25));
      const sol = new three.DirectionalLight(0xffffff, 2.4);
      sol.position.set(3.5, 5, 6);
      const contraluz = new three.DirectionalLight(0x7fc8ff, 1.3);
      contraluz.position.set(-4, 2, -3);
      cena.add(sol, contraluz);

      const polvo = modelo.criarPolvo();
      cena.add(polvo.raiz);

      const ajustar = () => {
        const w = caixa.current?.clientWidth ?? 0;
        const h = caixa.current?.clientHeight ?? 0;
        if (!w || !h) return;
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        renderer.setSize(w, h, false);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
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
      let estadoDaCor: EstadoDaTela | null = null;
      let quadrosDesdeACor = 0;
      const olhos = [{ x: 0, y: 0 }, { x: 0, y: 0 }];
      const alvo = new three.Vector3();

      const passo = (agora: number) => {
        quadro = requestAnimationFrame(passo);
        if (document.hidden) { ultimo = agora; return; }
        const { estado: e, economico: eco } = atual.current;
        // Econômico: um quadro sim, um não (~30 por segundo), com o tempo andando pelo relógio real.
        impar = !impar;
        if (eco && impar) return;
        t += Math.min(0.1, (agora - ultimo) / 1000);
        ultimo = agora;

        // A cor das ventosas é a do estado (`--cor-voz`); relida na troca de estado e de tempos em tempos (tema, cores).
        if (e !== estadoDaCor || ++quadrosDesdeACor > 90) {
          estadoDaCor = e;
          quadrosDesdeACor = 0;
          if (caixa.current) polvo.definirCorDoEstado(getComputedStyle(caixa.current).getPropertyValue('--cor-voz').trim());
        }

        const rect = tela.current!.getBoundingClientRect();
        const alcance = Math.max(rect.width, 160);
        const [esq, dir] = polvo.posicoesDosOlhos();
        [esq, dir].forEach((p, i) => {
          alvo.copy(p).project(camera);
          olhos[i] = { x: rect.left + ((alvo.x + 1) / 2) * rect.width, y: rect.top + ((1 - alvo.y) / 2) * rect.height };
        });
        const olhar: [Olhar, Olhar] = [direcaoDoOlhar(cursor, olhos[0], alcance), direcaoDoOlhar(cursor, olhos[1], alcance)];

        polvo.animar(t, e, nivel.current ?? 0, olhar);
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
