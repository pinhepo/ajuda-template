"use client";

import { useEffect, useRef, useState } from "react";
import { PALAVRA_DO_CORACAO } from "@/lib/campanha";

/**
 * Coração de cubinhos. Em 3D (three.js) balança devagar, bate como coração (tum-tum a cada 2,4 s),
 * gira com o dedo e volta sozinho para a frente. Sem WebGL, mostra o mesmo coração em 2D.
 * A animação pausa quando o coração sai da tela e respeita "reduzir movimento".
 */

const MAPA = [
  ".###...###.",
  "#####.#####",
  "###########",
  "###########",
  "###########",
  ".#########.",
  "..#######..",
  "...#####...",
  "....###....",
  ".....#.....",
];
const COR_A = "#EA4F3A";
const COR_B = "#F2664F";
const BRILHO = "#FFF8F0";
/** Três cubos brancos no canto de cima à esquerda (x,y no mapa). */
const BRILHOS = new Set(["1,0", "2,0", "1,1"]);
const COLUNAS = MAPA[0].length;
const LINHAS = MAPA.length;
const PERIODO = 2.4;

type Cubo = { x: number; y: number; z: number; cor: string };

const cheio = (x: number, y: number) => MAPA[y]?.[x] === "#";

/** Miolo com 3 camadas de profundidade, borda com 2: o coração fica "fofinho". */
function montarCubos(): Cubo[] {
  const cubos: Cubo[] = [];
  for (let y = 0; y < LINHAS; y++) {
    for (let x = 0; x < COLUNAS; x++) {
      if (!cheio(x, y)) continue;
      const borda = !cheio(x - 1, y) || !cheio(x + 1, y) || !cheio(x, y - 1) || !cheio(x, y + 1);
      const camadas = borda ? 2 : 3;
      for (let k = 0; k < camadas; k++) {
        const frente = k === camadas - 1;
        const cor = frente && BRILHOS.has(`${x},${y}`) ? BRILHO : (x + y + k) % 2 === 0 ? COR_A : COR_B;
        cubos.push({ x: x - (COLUNAS - 1) / 2, y: (LINHAS - 1) / 2 - y, z: k - (camadas - 1) / 2, cor });
      }
    }
  }
  return cubos;
}

const batida = (f: number) => {
  const pico = (c: number, w: number) => Math.exp(-(((f - c) / w) ** 2));
  return 1 + 0.075 * pico(0.06, 0.045) + 0.05 * pico(0.2, 0.045);
};

/** O mesmo coração em 2D: aparece antes do 3D carregar e quando não há WebGL. */
function Coracao2D() {
  return (
    <svg className="m-cora-2d" viewBox="-0.6 -0.6 11.2 10.4" aria-hidden="true">
      <g className="m-cora-2d-g">
        {MAPA.flatMap((linha, y) =>
          [...linha].map((c, x) =>
            c === "#" ? (
              <rect
                key={`${x},${y}`}
                x={x + 0.04}
                y={y + 0.04}
                width={0.92}
                height={0.92}
                rx={0.22}
                fill={BRILHOS.has(`${x},${y}`) ? BRILHO : (x + y) % 2 === 0 ? COR_A : COR_B}
              />
            ) : null,
          ),
        )}
        <text x="5" y="4.55" textAnchor="middle" className="m-cora-2d-texto" textLength={PALAVRA_DO_CORACAO.length > 3 ? 5.4 : undefined} lengthAdjust="spacingAndGlyphs">
          {PALAVRA_DO_CORACAO}
        </text>
      </g>
    </svg>
  );
}

export default function Coracao() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [tres, setTres] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let cancelado = false;
    let limpar = () => {};

    (async () => {
      const THREE = await import("three");
      const { RoundedBoxGeometry } = await import("three/addons/geometries/RoundedBoxGeometry.js");
      const { RoomEnvironment } = await import("three/addons/environments/RoomEnvironment.js");
      if (cancelado) return;

      let renderer: import("three").WebGLRenderer;
      try {
        renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance" });
      } catch {
        return; // sem WebGL: fica o coração 2D
      }
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      renderer.toneMapping = THREE.NoToneMapping;

      const cena = new THREE.Scene();
      const pmrem = new THREE.PMREMGenerator(renderer);
      cena.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
      cena.environmentIntensity = 0.38;

      const FOV = 24;
      const camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 100);
      const ELEV = 0.2;

      // mesma luz quente do carro
      cena.add(new THREE.HemisphereLight("#fff7ea", "#c7b79c", 0.55));
      const sol = new THREE.DirectionalLight("#fff1dc", 1.9);
      sol.position.set(-4, 12, 8);
      sol.castShadow = true;
      sol.shadow.mapSize.set(1024, 1024);
      sol.shadow.camera.left = -9;
      sol.shadow.camera.right = 9;
      sol.shadow.camera.top = 9;
      sol.shadow.camera.bottom = -9;
      sol.shadow.camera.near = 1;
      sol.shadow.camera.far = 40;
      sol.shadow.radius = 6;
      sol.shadow.bias = -0.0004;
      cena.add(sol);
      const contra = new THREE.DirectionalLight("#ffd9c2", 0.45);
      contra.position.set(5, 3, -6);
      cena.add(contra);

      // sombra suave no chão
      const chao = new THREE.Mesh(new THREE.CircleGeometry(12, 48), new THREE.ShadowMaterial({ opacity: 0.2 }));
      chao.rotation.x = -Math.PI / 2;
      chao.position.y = -5.9;
      chao.receiveShadow = true;
      cena.add(chao);

      const giro = new THREE.Group(); // rotação (balanço + dedo)
      const batimento = new THREE.Group(); // escala do "tum-tum"
      giro.add(batimento);
      cena.add(giro);

      const cubos = montarCubos();
      const geo = new RoundedBoxGeometry(0.94, 0.94, 0.94, 3, 0.18);
      const mat = new THREE.MeshPhysicalMaterial({ color: "#ffffff", roughness: 0.4, clearcoat: 0.35, clearcoatRoughness: 0.4 });
      const malha = new THREE.InstancedMesh(geo, mat, cubos.length);
      malha.castShadow = true;
      malha.receiveShadow = true;
      const m4 = new THREE.Object3D();
      const cor = new THREE.Color();
      cubos.forEach((c, i) => {
        m4.position.set(c.x, c.y, c.z);
        m4.updateMatrix();
        malha.setMatrixAt(i, m4.matrix);
        malha.setColorAt(i, cor.set(c.cor));
      });
      batimento.add(malha);

      // a palavra da campanha (DOE) na frente, na fonte de título do site
      const familia = getComputedStyle(canvas).getPropertyValue("--f-titulo").trim() || "Anton, Impact, sans-serif";
      try {
        await document.fonts.load(`300px ${familia}`, PALAVRA_DO_CORACAO);
      } catch {
        /* usa a fonte de reserva */
      }
      if (cancelado) {
        renderer.dispose();
        return;
      }
      const tela = document.createElement("canvas");
      tela.width = 1024;
      tela.height = 400;
      const ctx = tela.getContext("2d")!;
      ctx.font = `${PALAVRA_DO_CORACAO.length <= 3 ? 330 : Math.round((330 * 3) / PALAVRA_DO_CORACAO.length)}px ${familia}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "alphabetic";
      ctx.fillStyle = "rgba(120, 25, 12, 0.35)";
      ctx.fillText(PALAVRA_DO_CORACAO, 512, 322);
      ctx.fillStyle = "#FFF8F0";
      ctx.fillText(PALAVRA_DO_CORACAO, 512, 312);
      const textura = new THREE.CanvasTexture(tela);
      textura.colorSpace = THREE.SRGBColorSpace;
      textura.anisotropy = 4;
      const texto = new THREE.Mesh(
        new THREE.PlaneGeometry(6.4, 2.5),
        new THREE.MeshBasicMaterial({ map: textura, transparent: true, depthWrite: false, toneMapped: false }),
      );
      texto.position.set(0, 0.7, 1.5);
      batimento.add(texto);

      // ---------- enquadramento ----------
      const ajustar = () => {
        const w = canvas.clientWidth || 300;
        const h = canvas.clientHeight || 300;
        renderer.setSize(w, h, false);
        camera.aspect = w / h;
        const meiaAltura = Math.tan((FOV * Math.PI) / 360);
        const distancia = Math.max(12.6 / 2 / meiaAltura, 13.4 / 2 / (meiaAltura * camera.aspect));
        camera.position.set(0, Math.sin(ELEV) * distancia, Math.cos(ELEV) * distancia);
        camera.lookAt(0, -0.7, 0);
        camera.updateProjectionMatrix();
        pedir();
      };

      // ---------- movimento ----------
      const reduzido = window.matchMedia("(prefers-reduced-motion: reduce)");
      let visivel = true;
      let arrastando = false;
      let rotX = 0;
      let rotY = 0;
      let alvoX = 0;
      let alvoY = 0;
      let quadro = 0;
      let tAcumulado = 0;
      let ultimo = performance.now();

      const desenhar = (agora: number) => {
        quadro = 0;
        const dt = Math.min(0.05, (agora - ultimo) / 1000);
        ultimo = agora;
        const animando = visivel && !reduzido.matches && !document.hidden;
        if (animando) tAcumulado += dt;
        const t = tAcumulado;

        // quem soltou o dedo volta devagar para a frente
        if (!arrastando) {
          const k = 1 - Math.exp(-dt * 3.2);
          rotX += (0 - rotX) * k;
          rotY += (0 - rotY) * k;
        }
        alvoY = reduzido.matches ? 0 : 0.28 * Math.sin(t * 0.7);
        alvoX = reduzido.matches ? 0 : 0.05 * Math.sin(t * 0.5);
        giro.rotation.y = rotY + alvoY;
        giro.rotation.x = rotX + alvoX;
        const esc = reduzido.matches ? 1 : batida((t % PERIODO) / PERIODO);
        batimento.scale.setScalar(esc);
        batimento.position.y = reduzido.matches ? 0 : 0.12 * Math.sin(t * 1.1);

        renderer.render(cena, camera);
        const voltando = !arrastando && (Math.abs(rotX) > 0.002 || Math.abs(rotY) > 0.002);
        if (animando || arrastando || voltando) quadro = requestAnimationFrame(desenhar);
      };
      function pedir() {
        if (!quadro) {
          ultimo = performance.now();
          quadro = requestAnimationFrame(desenhar);
        }
      }

      const observador = new IntersectionObserver(([e]) => {
        visivel = e.isIntersecting;
        if (visivel) pedir();
      });
      observador.observe(canvas);
      const aoVisibilidade = () => {
        if (!document.hidden) pedir();
      };
      const aoMovimento = () => pedir();
      const redimensionador = new ResizeObserver(ajustar);
      redimensionador.observe(canvas);
      document.addEventListener("visibilitychange", aoVisibilidade);
      reduzido.addEventListener("change", aoMovimento);

      // ---------- dedo ----------
      let ax = 0;
      let ay = 0;
      const aoApertar = (e: PointerEvent) => {
        arrastando = true;
        ax = e.clientX;
        ay = e.clientY;
        canvas.setPointerCapture(e.pointerId);
        pedir();
      };
      const aoMover = (e: PointerEvent) => {
        if (!arrastando) return;
        rotY += (e.clientX - ax) * 0.012;
        rotX = Math.max(-0.6, Math.min(0.6, rotX + (e.clientY - ay) * 0.008));
        ax = e.clientX;
        ay = e.clientY;
        pedir();
      };
      const aoSoltar = () => {
        arrastando = false;
        pedir();
      };
      canvas.addEventListener("pointerdown", aoApertar);
      canvas.addEventListener("pointermove", aoMover);
      canvas.addEventListener("pointerup", aoSoltar);
      canvas.addEventListener("pointercancel", aoSoltar);

      setTres(true);
      ajustar();

      limpar = () => {
        cancelAnimationFrame(quadro);
        observador.disconnect();
        redimensionador.disconnect();
        document.removeEventListener("visibilitychange", aoVisibilidade);
        reduzido.removeEventListener("change", aoMovimento);
        canvas.removeEventListener("pointerdown", aoApertar);
        canvas.removeEventListener("pointermove", aoMover);
        canvas.removeEventListener("pointerup", aoSoltar);
        canvas.removeEventListener("pointercancel", aoSoltar);
        geo.dispose();
        mat.dispose();
        malha.dispose();
        textura.dispose();
        texto.geometry.dispose();
        (texto.material as import("three").Material).dispose();
        chao.geometry.dispose();
        (chao.material as import("three").Material).dispose();
        pmrem.dispose();
        renderer.dispose();
      };
    })().catch(() => {
      /* qualquer falha no 3D deixa o coração 2D no lugar */
    });

    return () => {
      cancelado = true;
      limpar();
    };
  }, []);

  return (
    <div className={`m-coracao${tres ? " m-coracao-3d" : ""}`} role="img" aria-label={`Coração feito de cubinhos vermelhos, escrito ${PALAVRA_DO_CORACAO}`}>
      <Coracao2D />
      <canvas ref={canvasRef} className="m-cora-canvas" />
    </div>
  );
}
