/* Campo para colocar a foto do Felipe. Só carrega no computador de quem edita o site
   (arquivo local ou localhost) e só enquanto imagens/felipe.jpg não existir.
   Recorta em 4:5, reduz para 1200 x 1500 px e baixa com o nome certo. A foto não sai do computador. */
(() => {
  "use strict";
  const foto = document.querySelector("#foto"), img = foto.querySelector("img");
  const campo = document.createElement("div");
  campo.className = "foto__campo";
  campo.innerHTML = `<p>Espaço da foto do Felipe. Arraste uma imagem para cá ou escolha no computador.</p>
    <div><input type="file" id="arquivo-foto" accept="image/*"><label class="botao botao--cheio" for="arquivo-foto">Escolher foto</label></div>`;
  foto.append(campo);
  const aviso = campo.querySelector("p");
  aviso.setAttribute("role", "status");

  async function usa(arquivo) {
    if (!arquivo) return;
    let bruta;
    try { bruta = await createImageBitmap(arquivo); }
    catch { aviso.textContent = "Não consegui abrir este arquivo. Tente uma imagem JPG ou PNG."; return; }
    const W = 1200, H = 1500, e = Math.max(W / bruta.width, H / bruta.height), tela = document.createElement("canvas");
    tela.width = W; tela.height = H;
    // Centraliza na largura e, na altura, preserva mais o alto (rosto)
    tela.getContext("2d").drawImage(bruta, (W - bruta.width * e) / 2, (H - bruta.height * e) * 0.25, bruta.width * e, bruta.height * e);
    const pronta = await new Promise((ok) => tela.toBlob(ok, "image/jpeg", 0.86));
    const url = URL.createObjectURL(pronta);
    img.src = url;
    foto.classList.remove("foto--vazia");
    campo.innerHTML = `<p>Isto é uma prévia. Baixe e salve na pasta “imagens” do site com o nome felipe.jpg.</p><a class="botao botao--cheio" download="felipe.jpg" href="${url}">Baixar felipe.jpg</a>`;
  }
  campo.querySelector("input").addEventListener("change", (e) => usa(e.target.files[0]));
  for (const t of ["dragenter", "dragover"]) foto.addEventListener(t, (e) => { e.preventDefault(); foto.classList.add("foto--solta"); });
  for (const t of ["dragleave", "drop"]) foto.addEventListener(t, () => foto.classList.remove("foto--solta"));
  foto.addEventListener("drop", (e) => { e.preventDefault(); usa(e.dataTransfer.files[0]); });
})();
