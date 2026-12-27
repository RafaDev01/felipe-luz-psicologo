/* Cena 3D: o logo em pé numa sala, com o sol atrás.
   A luz que passa entre as duas pessoas desenha o ψ no chão.

   Como usar no HTML:
     <div class="cena" data-cena="claro">        tema: claro | cobalto
       <div class="cena__alvo"></div>            as figuras se encaixam nesta caixa
     </div>

   Um único canvas atende todas as cenas da página: ele muda para a que estiver visível.
   Só desenha quando algo se mexe. Parada, a cena não gasta bateria.
   Sem WebGL2 ou em aparelho lento, entra a imagem parada (classe "cena--parada" no CSS). */
(() => {
  "use strict";

  const cenas = [...document.querySelectorAll("[data-cena]")];
  if (!cenas.length) return;

  const usarImagem = () => cenas.forEach((c) => c.classList.add("cena--parada"));
  const semMovimento = matchMedia("(prefers-reduced-motion: reduce)");
  const economia = navigator.connection && navigator.connection.saveData;

  const VERTICE = `#version 300 es
void main(){ vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(p * 2. - 1., 0, 1); }`;

  const PIXEL = `#version 300 es
precision highp float;
uniform vec2 uTela;     // tamanho do desenho em pixels
uniform vec4 uCamera;   // giro, altura, distância, foco
uniform vec2 uCentro;   // onde as figuras ficam na tela
uniform vec2 uSol;      // giro e altura do sol
uniform float uLuz;     // 0 apagada, 1 acesa
uniform float uVao;     // distância extra entre as duas pessoas
uniform float uTema;    // 0 claro, 1 cobalto
uniform int uAmostras;  // qualidade da luz no ar
out vec4 saida;

// Tons do cobalto, os mesmos de css/cores.css
const vec3 A50 = vec3(.945, .965, 1.), A100 = vec3(.859, .910, 1.), A200 = vec3(.765, .847, 1.),
           A300 = vec3(.584, .733, 1.), A400 = vec3(.384, .596, 1.), A500 = vec3(.196, .443, .933),
           A600 = vec3(.0824, .3294, .8118), A700 = vec3(.027, .255, .686), A800 = vec3(.004, .184, .549);

// ---- Formas do logo (1 unidade = 100 px do SVG, chão em y = 0, metade direita)
float caixaR(vec2 p, vec2 b, vec2 r) {
  float k = p.y > 0. ? r.x : r.y; vec2 q = abs(p) - b + k;
  return min(max(q.x, q.y), 0.) + length(max(q, 0.)) - k;
}
float corta(float a, float b, float r) {
  vec2 u = vec2(a + r, b + r); return min(max(u.x, u.y), 0.) + length(max(u, 0.)) - r;
}
float cabeca2(vec2 p) { return length(p - vec2(.35, 1.875)) - .215; }
float corpo2(vec2 p) { return corta(caixaR(p - vec2(0., 1.025), vec2(.59, .515), vec2(.235, .46)), .12 - p.x, .07); }
float poltrona2(vec2 p) {
  float fora = caixaR(p - vec2(0., .76), vec2(1.15, .76), vec2(.18, .32));
  float vazio = caixaR(p - vec2(0., 1.96), vec2(.79, 1.65), vec2(.1, .652));
  return corta(corta(fora, -vazio, .18), .12 - p.x, .05);
}
float marca2(vec2 p) { p.x = abs(p.x) - uVao; return min(cabeca2(p), min(corpo2(p), poltrona2(p))); }
float espessura(float d, float z, float h, float r) {
  vec2 w = vec2(d + r, abs(z) - h + r); return min(max(w.x, w.y), 0.) + length(max(w, 0.)) - r;
}
float mapa(vec3 p) {
  p.x = abs(p.x) - uVao;
  float c = length(p - vec3(.35, 1.875, 0.)) - .215;
  return min(c, min(espessura(corpo2(p.xy), p.z, .25, .06), espessura(poltrona2(p.xy), p.z, .36, .06)));
}
vec3 normal(vec3 p) {
  vec2 e = vec2(.0012, -.0012);
  return normalize(e.xyy * mapa(p + e.xyy) + e.yyx * mapa(p + e.yyx) + e.yxy * mapa(p + e.yxy) + e.xxx * mapa(p + e.xxx));
}

// ---- Sombra: segue do ponto até o sol e vê onde cruza o plano do logo.
// Quanto mais longe, mais macia, como numa sala de verdade.
float sombra(vec3 p, vec3 L, float abre) {
  float s = 1.;
  for (int i = 0; i < 2; i++) {
    float t = ((i == 0 ? -.07 : .07) - p.z) / L.z;
    if (t > 0.) { float w = .012 + abre * t; s = min(s, smoothstep(-w, w, marca2(p.xy + L.xy * t))); }
  }
  return s;
}
float luzNoAr(vec3 p, vec3 L) {
  float t = -p.z / L.z; if (t <= 0.) return 1.;
  float w = .02 + .03 * t; return smoothstep(-w, w, marca2(p.xy + L.xy * t));
}
float grao(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec2 encosta(vec3 ro, vec3 rd, vec3 c, vec3 b) {
  vec3 m = 1. / rd, n = m * (ro - c), k = abs(m) * b, a = -n - k, d = -n + k;
  return vec2(max(max(a.x, a.y), a.z), min(min(d.x, d.y), d.z));
}

vec3 pintaFigura(vec3 p, vec3 rd, vec3 L) {
  vec3 n = normal(p);
  float direta = max(dot(n, L), 0.);
  float s = direta > 0. ? sombra(p + n * .02, L, .05) : 0.;
  float oc = 0., e = 1.;
  for (int i = 1; i < 5; i++) { float h = .07 * float(i); oc += (h - mapa(p + n * h)) * e; e *= .7; }
  float ao = clamp(1. - 1.5 * oc, 0., 1.) * mix(.7, 1., smoothstep(0., .6, p.y));
  float borda = pow(1. - max(dot(n, -rd), 0.), 3.5);
  float brilho = pow(max(dot(n, normalize(L - rd)), 0.), 70.) * s;
  float frente = max(dot(n, normalize(vec3(-.45, .5, .85))), 0.);
  float v = (.34 * frente + .20 * (.5 + .5 * n.y) + .08 * (.5 - .5 * n.y)) * ao + (.62 * direta * s + .34 * borda) * uLuz;
  vec3 azul = mix(A800, A700, smoothstep(0., .2, v));
  azul = mix(azul, A600, smoothstep(.18, .36, v)); azul = mix(azul, A500, smoothstep(.46, .72, v)); azul = mix(azul, A300, smoothstep(.78, 1.2, v));
  vec3 branco = mix(A300, A200, smoothstep(0., .22, v));
  branco = mix(branco, A50, smoothstep(.18, .42, v)); branco = mix(branco, vec3(1.), smoothstep(.4, .62, v));
  return mix(azul, branco, uTema) + brilho * .35 * uLuz;
}

void main() {
  vec2 uv = (2. * gl_FragCoord.xy - uTela) / uTela.y - uCentro;
  float sa = sin(uCamera.x), ca = cos(uCamera.x), se = sin(uCamera.y), ce = cos(uCamera.y);
  vec3 frenteC = -vec3(sa * ce, se, ca * ce), ro = vec3(0., 1.04, 0.) - frenteC * uCamera.z;
  vec3 dir = normalize(cross(frenteC, vec3(0, 1, 0))), cima = cross(dir, frenteC);
  vec3 rd = normalize(uv.x * dir + uv.y * cima + uCamera.w * frenteC);
  vec3 L = normalize(vec3(sin(uSol.x) * cos(uSol.y), sin(uSol.y), -cos(uSol.x) * cos(uSol.y)));

  // Sala: o clarão nasce atrás das figuras. Medido em tamanhos de figura, para ficar igual em qualquer tela
  float porte = uCamera.w / uCamera.z * 2.1;
  float r = length(uv / porte * vec2(.52, .74) - vec2(0., .02));
  float clarao = exp(-r * r * 1.1) * uLuz;
  vec3 salaClara = mix(mix(mix(A200, A100, .5), A100, smoothstep(1.7, .4, r)), vec3(1.), clarao);
  vec3 salaAzul = mix(mix(A700, A600, smoothstep(1.5, .3, r)), A400, clarao * clarao * .5);
  vec3 sala = mix(salaClara, salaAzul, uTema), cor = sala;

  float tChao = rd.y < 0. ? -ro.y / rd.y : 1e3;
  if (tChao < 60.) {
    vec3 p = ro + rd * tChao;
    float s = sombra(p, L, .032) * uLuz;
    float contato = smoothstep(0., 1., clamp(length(max(vec2(marca2(vec2(p.x, .02)), abs(p.z) - .30), 0.)) * 4.5, 0., 1.));
    float d = length((p.xz - vec2(0., .9)) * vec2(1. + uTema * .7, 1.)), perto = exp(-d * d * .045);
    vec3 iluminado = mix(mix(salaClara, vec3(1.), perto * .95 * uLuz), mix(salaAzul, A400, perto * .62 * uLuz), uTema);
    vec3 escuro = mix(mix(salaClara, mix(A300, A400, .30), .2 + .8 * perto), mix(salaAzul, A800, .25 + .75 * perto), uTema);
    cor = mix(escuro, iluminado, s);
    cor = mix(mix(cor, mix(A500, A800, uTema), .5), cor, contato);
    cor = mix(sala, cor, exp(-max(tChao - uCamera.z, 0.) * .12));
  }

  // Figuras. A borda é suavizada pela menor distância do raio, sem custo extra
  float tFim = min(tChao, 60.), px = 2. / (uTela.y * uCamera.w);
  vec2 cx = encosta(ro, rd, vec3(0., 1.05, 0.), vec3(1.18 + uVao, 1.07, .39));
  bool figura = false;
  if (cx.x < cx.y && cx.y > 0.) {
    float t = max(cx.x, 0.), menor = 1e3, tMenor = t; bool bateu = false;
    for (int i = 0; i < 60; i++) {
      float h = mapa(ro + rd * t);
      if (h < .0006 * t) { bateu = true; break; }
      if (h / t < menor) { menor = h / t; tMenor = t; }
      t += h; if (t > cx.y) break;
    }
    float cobre = bateu ? 1. : clamp(1. - menor / px, 0., 1.);
    if (!bateu) t = tMenor;
    if (cobre > 0. && t < tChao + .02) { cor = mix(cor, pintaFigura(ro + rd * t, rd, L), cobre); if (bateu) { tFim = t; figura = true; } }
  }

  // Luz no ar: o feixe que passa entre as duas pessoas
  float escuro = 0., claro = 0., t0 = max(uCamera.z - 3.6, .2), t1 = min(tFim, uCamera.z + .4);
  float dt = (t1 - t0) / float(uAmostras);
  if (dt > 0.) {
    float t = t0 + dt * grao(gl_FragCoord.xy);
    for (int i = 0; i < uAmostras; i++) {
      vec3 p = ro + rd * t;
      float f = exp(-p.x * p.x * .4 - max(p.z, 0.) * .5) * smoothstep(-.05, .35, p.y) * step(0., p.z);
      float l = luzNoAr(p, L);
      escuro += (1. - l) * f * dt;
      claro += l * f * dt * smoothstep(1.2, .7, abs(p.x - p.z * L.x / L.z)) * smoothstep(2.2, 1.2, p.y - p.z * L.y / L.z);
      t += dt;
    }
    cor = mix(cor, mix(A300, A800, uTema), clamp(escuro * (figura ? .0 : .22) * uLuz, 0., .5));
    cor = mix(cor, mix(vec3(1.), A200, uTema), clamp(claro * (figura ? .07 : .30) * uLuz, 0., .55));
  }

  cor += (grao(gl_FragCoord.xy + 7.) - .5) / 170.;  // evita faixas no degradê
  saida = vec4(cor, 1.);
}`;

  // ---- Prepara o WebGL
  const tela = document.createElement("canvas");
  tela.className = "cena__tela";
  tela.setAttribute("aria-hidden", "true");
  const gl = economia ? null : tela.getContext("webgl2", { alpha: false, antialias: false, depth: false, powerPreference: "low-power" });
  if (!gl) return usarImagem();

  const compila = (tipo, texto) => { const s = gl.createShader(tipo); gl.shaderSource(s, texto); gl.compileShader(s); return s; };
  const programa = gl.createProgram();
  gl.attachShader(programa, compila(gl.VERTEX_SHADER, VERTICE));
  gl.attachShader(programa, compila(gl.FRAGMENT_SHADER, PIXEL));
  gl.linkProgram(programa);

  const paralelo = gl.getExtension("KHR_parallel_shader_compile");
  const u = {};
  const pronto = () => {
    if (paralelo && !gl.getProgramParameter(programa, paralelo.COMPLETION_STATUS_KHR)) return void setTimeout(pronto, 30);
    if (!gl.getProgramParameter(programa, gl.LINK_STATUS)) { console.warn("Cena: shader não compilou"); return usarImagem(); }
    gl.useProgram(programa);
    for (const n of ["uTela", "uCamera", "uCentro", "uSol", "uLuz", "uVao", "uTema", "uAmostras"]) u[n] = gl.getUniformLocation(programa, n);
    comeca();
  };

  // ---- Direção da cena
  const FOCO = 2.6;
  const POSE = {
    claro: { tema: 0, giro: -0.24, altura: 0.36, solGiro: 0.1, solAltura: 0.56, virada: 0.4 },
    cobalto: { tema: 1, giro: -0.36, altura: 0.34, solGiro: -0.1, solAltura: 0.52, virada: 0.34 },
  };
  const ABERTURA = 2400; // ms até as figuras se encontrarem e a luz acender

  let atual = null, inicio = 0, quadro = 0, antes = 0, escala = 0.8, descanso = 0;
  const ponteiro = { x: 0, y: 0 }, suave = { x: 0, y: 0, rolagem: 0 };
  const vistas = new Map(cenas.map((el) => [el, { visivel: 0, aberta: false }]));
  const tempos = [];

  function medidas(el) {
    const c = el.getBoundingClientRect(), a = el.querySelector(".cena__alvo").getBoundingClientRect();
    const alto = Math.min(a.height, a.width * (2.09 / 2.3));
    return {
      w: c.width, h: c.height,
      dist: (2.09 * FOCO * c.height) / 2 / alto,
      x: (a.left + a.width / 2 - c.left - c.width / 2) / (c.height / 2),
      y: (c.height / 2 - (a.top + a.height / 2 - c.top)) / (c.height / 2),
      rolagem: Math.min(1, Math.max(-1, (innerHeight / 2 - (c.top + c.height / 2)) / ((innerHeight + c.height) / 2))),
    };
  }

  function desenha(m, abertura, nitido) {
    const pose = POSE[atual.dataset.cena], dpr = Math.min(devicePixelRatio || 1, 2);
    let k = Math.min(dpr, Math.sqrt((nitido ? 2.6e6 : 1.4e6) / (m.w * m.h)));
    if (!nitido) k *= escala;
    const w = Math.max(1, Math.round(m.w * k)), h = Math.max(1, Math.round(m.h * k));
    if (tela.width !== w || tela.height !== h) { tela.width = w; tela.height = h; gl.viewport(0, 0, w, h); }
    const junta = 1 - Math.pow(1 - Math.min(1, abertura / 0.8), 4);
    const acende = Math.min(1, Math.max(0, (abertura - 0.25) / 0.75));
    gl.uniform2f(u.uTela, w, h);
    gl.uniform4f(u.uCamera, pose.giro + suave.x * 0.07, pose.altura - suave.y * 0.03, m.dist, FOCO);
    gl.uniform2f(u.uCentro, m.x, m.y);
    gl.uniform2f(u.uSol, pose.solGiro + suave.x * 0.2 + suave.rolagem * pose.virada, pose.solAltura + Math.abs(suave.rolagem) * 0.12 - suave.y * 0.04);
    gl.uniform1f(u.uLuz, acende * acende * (3 - 2 * acende));
    gl.uniform1f(u.uVao, 0.5 * (1 - junta));
    gl.uniform1f(u.uTema, pose.tema);
    gl.uniform1i(u.uAmostras, nitido ? 28 : 12);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  function anima(agora) {
    quadro = 0;
    if (!atual || document.hidden) { antes = 0; return; }
    const parado = semMovimento.matches, v = vistas.get(atual), m = medidas(atual);
    const passo = antes ? agora - antes : 16;
    antes = agora;
    if (!inicio) inicio = agora;
    const abertura = parado || v.aberta ? 1 : Math.min(1, (agora - inicio) / ABERTURA);
    if (abertura === 1) v.aberta = true;

    const f = 1 - Math.exp(-passo / 170);
    const alvoR = parado ? 0 : m.rolagem;
    if (parado) { suave.x = suave.y = 0; }
    suave.x += (ponteiro.x * !parado - suave.x) * f;
    suave.y += (ponteiro.y * !parado - suave.y) * f;
    suave.rolagem += (alvoR - suave.rolagem) * (parado ? 1 : f);
    const mexendo = abertura < 1 || Math.abs(ponteiro.x - suave.x) + Math.abs(ponteiro.y - suave.y) + Math.abs(alvoR - suave.rolagem) * 2 > 0.006;

    if (mexendo && !parado) {
      desenha(m, abertura, false);
      // Ajusta a resolução ao aparelho. Se nem no mínimo der conta, fica a imagem parada
      if (passo < 400) tempos.push(passo);
      if (tempos.length >= 14) {
        const media = tempos.splice(0).sort((a, b) => a - b)[7];
        if (media > 23) { if (escala <= 0.4 && media > 70) return desiste(); escala = Math.max(0.4, escala * 0.8); }
        else if (media < 17.5) escala = Math.min(1, escala * 1.1);
      }
      descanso = 0;
      pede();
    } else {
      // Parou: um último quadro em alta definição e descansa
      if (!descanso) descanso = agora;
      if (parado || agora - descanso > 260) { desenha(m, 1, true); antes = 0; descanso = 0; }
      else pede();
    }
    atual.classList.add("cena--viva");
  }
  const pede = () => { if (!quadro) quadro = requestAnimationFrame(anima); };

  function desiste() { cancelAnimationFrame(quadro); quadro = 0; atual = null; observador.disconnect(); tela.remove(); usarImagem(); }

  const observador = new IntersectionObserver((itens) => {
    for (const i of itens) vistas.get(i.target).visivel = i.isIntersecting ? i.intersectionRect.height : 0;
    const [el, v] = [...vistas].sort((a, b) => b[1].visivel - a[1].visivel)[0];
    if (!v.visivel) { atual = null; antes = 0; return; }
    if (el !== atual) {
      if (atual) atual.classList.remove("cena--viva");
      atual = el; inicio = 0; antes = 0;
      suave.rolagem = medidas(el).rolagem;
      el.prepend(tela);
    }
    pede();
  }, { threshold: [0, 0.15, 0.3, 0.5, 0.75, 1] });

  function comeca() {
    cenas.forEach((c) => observador.observe(c));
    addEventListener("scroll", pede, { passive: true });
    addEventListener("resize", pede);
    document.addEventListener("visibilitychange", pede);
    semMovimento.addEventListener("change", pede);
    if (matchMedia("(hover: hover) and (pointer: fine)").matches) {
      addEventListener("pointermove", (e) => {
        ponteiro.x = (e.clientX / innerWidth) * 2 - 1;
        ponteiro.y = (e.clientY / innerHeight) * 2 - 1;
        pede();
      }, { passive: true });
    }
  }
  tela.addEventListener("webglcontextlost", (e) => { e.preventDefault(); desiste(); });
  pronto();
})();
