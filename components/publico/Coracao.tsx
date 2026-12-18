"use client";
// Coração 3D macio (three.js): forma de coração "estufada", como uma almofada de veludo.
// Flutua devagar, bate de leve e pode ser girado com o dedo/mouse.
// Ao tocar em "Doar", ele infla até cobrir a tela (evento "coracao:inflar"), para a passagem à próxima tela.
// Enquanto carrega, o espaço fica vazio; quando fica pronto, o coração "surge" (cresce com um leve
// quique e um giro). Só sem WebGL é que aparece a imagem do coração.
import { useEffect, useRef, useState } from "react";

export default function Coracao() {
  const caixa = useRef<HTMLDivElement>(null);
  const tela = useRef<HTMLCanvasElement>(null);
  const [pronto, setPronto] = useState(false);
  const [semWebgl, setSemWebgl] = useState(false);

  useEffect(() => {
    let parar = () => {};
    let cancelado = false;

    (async () => {
      const THREE = await import("three");
      if (cancelado || !tela.current || !caixa.current) return;

      let render: import("three").WebGLRenderer;
      try {
        render = new THREE.WebGLRenderer({ canvas: tela.current, antialias: true, alpha: true });
      } catch {
        setSemWebgl(true);
        return;
      }
      render.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      render.outputColorSpace = THREE.SRGBColorSpace;
      render.toneMapping = THREE.NoToneMapping;

      const cena = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 50);
      camera.position.set(0, 0.1, 5.4);

      // Forma do coração: curva clássica do coração, extrudada com borda arredondada (efeito de almofada)
      // e normais suavizadas. Tudo calculado aqui, sem arquivo de modelo 3D.
      const { mergeVertices } = await import("three/examples/jsm/utils/BufferGeometryUtils.js");
      if (cancelado || !caixa.current) return render.dispose();
      const forma = new THREE.Shape();
      for (let i = 0; i <= 72; i++) {
        const t = (i / 72) * Math.PI * 2;
        const x = (16 * Math.sin(t) ** 3) / 16;
        const y = (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) / 16;
        if (i === 0) forma.moveTo(x, y);
        else forma.lineTo(x, y);
      }
      let geo: import("three").BufferGeometry = new THREE.ExtrudeGeometry(forma, {
        depth: 0.28,
        bevelEnabled: true,
        bevelThickness: 0.42,
        bevelSize: 0.3,
        bevelSegments: 14,
        curveSegments: 72,
      });
      geo.deleteAttribute("uv");
      geo.deleteAttribute("normal");
      geo = mergeVertices(geo, 1e-4);
      geo.computeVertexNormals();
      geo.center();
      geo.scale(0.98, 0.98, 0.98);

      // Visual fosco e macio (como argila/veludo): reflexo de estúdio bem fraco, sem verniz,
      // luz principal suave de cima à esquerda e preenchimento quente vindo de baixo.
      const { RoomEnvironment } = await import("three/examples/jsm/environments/RoomEnvironment.js");
      // Mesmo cuidado depois do último carregamento (antes, sair da página aqui dava erro em "medir").
      if (cancelado || !caixa.current) {
        geo.dispose();
        return render.dispose();
      }
      const pmrem = new THREE.PMREMGenerator(render);
      const ambiente = pmrem.fromScene(new RoomEnvironment(), 0.08).texture;
      cena.environment = ambiente;
      pmrem.dispose();

      const material = new THREE.MeshPhysicalMaterial({
        color: new THREE.Color("#e2300e"),
        roughness: 0.58,
        metalness: 0,
        sheen: 0.15,
        sheenRoughness: 0.9,
        sheenColor: new THREE.Color("#ff6a3d"),
        envMapIntensity: 0.12,
      });
      const coracao = new THREE.Mesh(geo, material);
      const grupo = new THREE.Group();
      grupo.add(coracao);
      cena.add(grupo);

      cena.add(new THREE.HemisphereLight(0xfff1e8, 0x3a0c06, 0.4));
      const chave = new THREE.DirectionalLight(0xffeedd, 1.9);
      chave.position.set(-3, 4, 3.5);
      cena.add(chave);
      const recorte = new THREE.DirectionalLight(0xffc9b8, 0.35);
      recorte.position.set(3, -1, -3);
      cena.add(recorte);

      const medir = () => {
        const el = caixa.current;
        if (!el) return;
        const w = el.clientWidth;
        const h = el.clientHeight;
        render.setSize(w, h, false);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
      };
      medir();
      const ro = new ResizeObserver(medir);
      ro.observe(caixa.current);

      // Girar com o dedo/mouse; volta sozinho devagar.
      let arrastando = false;
      let ultimoX = 0;
      let giroExtra = 0;
      const el = tela.current;
      const baixo = (e: PointerEvent) => {
        arrastando = true;
        ultimoX = e.clientX;
        el.setPointerCapture(e.pointerId);
      };
      const move = (e: PointerEvent) => {
        if (!arrastando) return;
        giroExtra += (e.clientX - ultimoX) * 0.012;
        ultimoX = e.clientX;
      };
      const solta = () => {
        arrastando = false;
      };
      el.addEventListener("pointerdown", baixo);
      el.addEventListener("pointermove", move);
      el.addEventListener("pointerup", solta);
      el.addEventListener("pointercancel", solta);

      const calmo = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const relogio = new THREE.Clock();
      let quadro = 0;
      const sombra = caixa.current.querySelector<HTMLElement>(".coracao3d-sombra");
      // Só desenha enquanto o coração está na tela (economiza bateria no celular).
      let naTela = true;
      const io = new IntersectionObserver(([e]) => (naTela = e.isIntersecting));
      io.observe(caixa.current);

      // ---------- Inflar até cobrir a tela (transição para "Doar") ----------
      // O canvas passa a ocupar a tela toda (CSS .coracao3d-inflando) e a câmera é ajustada para o
      // coração começar exatamente onde estava; depois ele vai para o centro e cresce.
      let inflar0 = -1;
      let rot0 = { x: 0, y: 0 };
      let base = { x: 0, y: 0 };
      const pixel = new Uint8Array(4);
      const gl = render.getContext();
      const aoInflar = () => {
        if (inflar0 >= 0 || calmo || !naTela || !caixa.current || !tela.current) return;
        const r = caixa.current.getBoundingClientRect();
        const vw = window.innerWidth;
        const vh = window.innerHeight;
        ro.disconnect();
        tela.current.classList.add("coracao3d-inflando");
        render.setSize(vw, vh, false);
        camera.fov = (2 * Math.atan(Math.tan((30 * Math.PI) / 360) * (vh / r.height)) * 180) / Math.PI;
        camera.aspect = vw / vh;
        camera.updateProjectionMatrix();
        base = { x: (2 * (r.left + r.width / 2)) / vw - 1, y: 1 - (2 * (r.top + r.height / 2)) / vh };
        rot0 = { x: grupo.rotation.x, y: grupo.rotation.y };
        if (sombra) sombra.style.opacity = "0";
        inflar0 = relogio.getElapsedTime();
      };
      window.addEventListener("coracao:inflar", aoInflar);
      const passoInflar = (t: number) => {
        const p = Math.min(1, (t - inflar0) / 0.78);
        // 1) encolhe de leve (respira), 2) cresce acelerando
        const q = Math.max(0, (p - 0.16) / 0.84);
        const s = p < 0.16 ? 1 - 0.07 * Math.sin((p / 0.16) * Math.PI) : 1 + 8.5 * q ** 2.4;
        const vai = 1 - (1 - Math.min(1, q * 1.6)) ** 3; // vai para o centro logo no começo
        camera.projectionMatrix.elements[8] = -base.x * (1 - vai);
        camera.projectionMatrix.elements[9] = -base.y * (1 - vai);
        grupo.rotation.y = rot0.y * (1 - vai);
        grupo.rotation.x = rot0.x * (1 - vai);
        grupo.position.y = -0.05 * (s - 1);
        grupo.scale.setScalar(s);
        render.render(cena, camera);
        // Cor do centro da tela: o véu vermelho que segue a transição usa a mesma cor.
        gl.readPixels(gl.drawingBufferWidth >> 1, gl.drawingBufferHeight >> 1, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
        if (pixel[3] > 200) (window as unknown as { __corCoracao?: string }).__corCoracao = `rgb(${pixel[0]},${pixel[1]},${pixel[2]})`;
      };

      let surgiu0 = -1;
      const passo = () => {
        if (inflar0 >= 0) {
          passoInflar(relogio.getElapsedTime());
          quadro = requestAnimationFrame(passo);
          return;
        }
        if (!naTela) {
          quadro = requestAnimationFrame(passo);
          return;
        }
        const t = relogio.getElapsedTime();
        if (surgiu0 < 0) surgiu0 = t;
        // Surgimento: cresce de quase nada com um quique (easeOutBack) e meia volta, em ~0,9 s.
        const x = calmo ? 1 : Math.min(1, (t - surgiu0) / 0.9);
        const k = 2.2;
        const surge = x >= 1 ? 1 : 1 + (k + 1) * (x - 1) ** 3 + k * (x - 1) ** 2;
        if (!arrastando) giroExtra *= 0.95;
        const balanço = calmo ? 0 : Math.sin(t * 0.7) * 0.32;
        grupo.rotation.y = balanço + giroExtra - (1 - Math.min(1, x * 1.15)) ** 2 * 2.4;
        grupo.rotation.x = calmo ? 0 : Math.sin(t * 0.5) * 0.05;
        const sobe = calmo ? 0 : Math.sin(t * 1.1) * 0.06;
        grupo.position.y = sobe - (1 - surge) * 0.35;
        // batida dupla a cada 1,6 s
        const f = (t % 1.6) / 1.6;
        const batida = calmo ? 0 : Math.exp(-((f - 0.08) ** 2) / 0.0012) * 0.045 + Math.exp(-((f - 0.24) ** 2) / 0.0016) * 0.03;
        grupo.scale.setScalar(Math.max(0.001, surge) * (1 + batida));
        if (sombra) sombra.style.transform = `translateX(-50%) scale(${Math.max(0, Math.min(1, surge)) * (1 - sobe * 1.4)})`;
        render.render(cena, camera);
        quadro = requestAnimationFrame(passo);
      };
      passo();
      setPronto(true);

      parar = () => {
        cancelAnimationFrame(quadro);
        window.removeEventListener("coracao:inflar", aoInflar);
        ro.disconnect();
        io.disconnect();
        el.removeEventListener("pointerdown", baixo);
        el.removeEventListener("pointermove", move);
        el.removeEventListener("pointerup", solta);
        el.removeEventListener("pointercancel", solta);
        geo.dispose();
        material.dispose();
        ambiente.dispose();
        render.dispose();
      };
    })().catch(() => setSemWebgl(true));

    return () => {
      cancelado = true;
      parar();
    };
  }, []);

  return (
    <div className={`coracao3d coracao3d-macio${pronto ? " pronto" : ""}`} ref={caixa} aria-hidden="true">
      {semWebgl && (
        // Sem WebGL: coração desenhado (imagem leve, sem arquivo externo).
        <svg className="coracao3d-reserva" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
          <path fill="#e2300e" d="M12 21.2c-.3 0-.6-.1-.8-.3C6.3 16.8 2.5 13.4 2.5 8.9 2.5 5.9 4.8 3.6 7.6 3.6c1.8 0 3.4.9 4.4 2.4 1-1.5 2.6-2.4 4.4-2.4 2.8 0 5.1 2.3 5.1 5.3 0 4.5-3.8 7.9-8.7 12-.2.2-.5.3-.8.3z" />
        </svg>
      )}
      {!semWebgl && <canvas ref={tela} />}
      <span className="coracao3d-sombra" />
    </div>
  );
}
