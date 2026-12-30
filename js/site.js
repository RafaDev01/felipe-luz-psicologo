(() => {
  "use strict";
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];

  /* ---------- Primeira mensagem: escreve conforme a pessoa marca. Nada é guardado nem enviado daqui. */
  const escolhas = $("#escolhas"), previa = $("#previa"), enviar = $("#enviar");
  const lista = new Intl.ListFormat("pt-BR", { style: "long", type: "conjunction" });
  function escreve() {
    const marcados = (nome) => $$(`input[name="${nome}"]:checked`, escolhas).map((i) => i.value);
    const temas = marcados("tema"), frases = marcados("frase");
    const partes = [["Olá, Felipe. Encontrei o seu site e quero saber como começar a terapia."]];
    if (temas.length) partes.push([`Gostaria de conversar sobre ${lista.format(temas)}.`, true]);
    frases.forEach((f) => partes.push([f, true]));
    partes.push(["Quais horários você tem disponíveis?"]);
    previa.replaceChildren(...partes.flatMap(([texto, novo], i) => {
      const no = novo ? Object.assign(document.createElement("mark"), { textContent: texto }) : document.createTextNode(texto);
      return i ? [" ", no] : [no];
    }));
    const url = new URL(enviar.href);
    enviar.href = `${url.origin}${url.pathname}?text=${encodeURIComponent(partes.map((p) => p[0]).join(" "))}`;
  }
  escolhas.addEventListener("change", escreve);
  escolhas.addEventListener("submit", (e) => e.preventDefault());
  escreve(); // o navegador pode ter restaurado as marcações ao voltar

  /* ---------- Topo: o botão dele fica cheio quando o botão da abertura sai da tela */
  const topo = $(".topo");
  new IntersectionObserver(([i]) => {
    topo.classList.toggle("topo--rolou", !i.isIntersecting && i.boundingClientRect.top < innerHeight / 2);
  }).observe($(".abertura .botao"));

  // O texto passa por baixo do topo assim que a página rola, então o fundo entra logo
  const fundoDoTopo = () => topo.classList.toggle("topo--solido", scrollY > 8);
  addEventListener("scroll", fundoDoTopo, { passive: true });
  fundoDoTopo();

  /* ---------- WhatsApp flutuante: aparece só quando nenhum botão do WhatsApp está na tela */
  const flutuante = $(".flutuante"), naTela = new Set();
  const confere = (itens) => {
    itens.forEach((i) => naTela[i.isIntersecting ? "add" : "delete"](i.target));
    flutuante.classList.toggle("flutuante--visivel", !naTela.size);
  };
  const vigia = new IntersectionObserver(confere, { rootMargin: `-${topo.offsetHeight}px 0px 0px` }); // o que está atrás do topo não conta como visto
  $$('main .botao[href*="wa.me"]').forEach((b) => vigia.observe(b));
  // Também sai enquanto o 188 e o 192 passam pela faixa de baixo da tela, onde o ícone fica
  const emergencia = new IntersectionObserver(confere, { rootMargin: "-85% 0px 0px" });
  $$('a[href^="tel:"]').forEach((a) => emergencia.observe(a));

  /* ---------- Como funciona: o desenho acompanha a etapa que está no meio da tela */
  const encontro = $(".encontro"), passos = $$(".etapas li");
  const etapas = new IntersectionObserver(() => {
    const passados = passos.filter((li) => li.getBoundingClientRect().top < innerHeight * 0.56);
    encontro.dataset.etapa = Math.max(1, passados.length);
  }, { rootMargin: "0px 0px -45% 0px" });
  passos.forEach((li) => etapas.observe(li));

  /* ---------- Foto: sem o arquivo, mostra a silhueta. No computador de quem edita, mostra também o campo. */
  const foto = $("#foto"), img = $("img", foto);
  const semFoto = () => {
    foto.classList.add("foto--vazia");
    if (["", "localhost", "127.0.0.1"].includes(location.hostname)) {
      document.head.append(Object.assign(document.createElement("script"), { src: "js/foto.js" }));
    }
  };
  if (img.complete && !img.naturalWidth && img.currentSrc) semFoto();
  else img.addEventListener("error", semFoto, { once: true });
})();
