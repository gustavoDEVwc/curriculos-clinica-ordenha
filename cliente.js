// Melhorias do cadastro: regra do medidor, cliente duplicado e ficha em PDF
const semMedidor = (ext, tipo, marca) =>
  ext == "Sim" && (tipo == "Não usa" || marca == "Não usa");
const MSG_MEDIDOR =
  "Extração = Sim, mas o medidor está como “Não usa”. Não há extração sem medidor.";

// Aviso na tela, junto do campo (chamado no fim de sync())
function avisoMedidor() {
  const f = $("#f").elements;
  let a = $("#avmed");
  if (!a) {
    f.medidor_leite
      .closest(".g")
      .insertAdjacentHTML(
        "afterend",
        `<p id="avmed" role="alert" style="color:var(--w)">⚠ ${MSG_MEDIDOR}</p>`,
      );
    a = $("#avmed");
  }
  a.hidden = !semMedidor(f.extracao.value, f.medidor_leite.value, f.medidor_marca.value);
}

const digitos = (t) => String(t || "").replace(/\D/g, "").replace(/^55(?=\d{10,11}$)/, "");
// Mesmo nome e cidade, ou mesmo telefone
function acharDuplicado(o, L) {
  const tel = digitos(o.telefone);
  return L.find(
    (c) =>
      c.id != o.id &&
      ((nrm(c.nome) == nrm(o.nome) && nrm(c.cidade) == nrm(o.cidade)) ||
        (tel.length >= 8 && digitos(c.telefone) == tel)),
  );
}

// Antes de salvar: false = o usuário desistiu
function confirmaCadastro(o) {
  // em edição, só confere se nome, cidade ou telefone mudaram
  const mudou = !cur.id || ["nome", "cidade", "telefone"].some((k) => o[k] != cur[k]);
  const d = mudou && acharDuplicado(o, DB.clientes);
  if (
    d &&
    !confirm(
      `Possível cliente duplicado:\n${d.nome} · ${d.cidade} · ${d.telefone || "sem telefone"}\nVendedor: ${d.vendedor || "não informado"}\n\nSalvar mesmo assim?`,
    )
  )
    return false;
  return (
    !semMedidor(o.extracao, o.medidor_leite, o.medidor_marca) ||
    confirm(MSG_MEDIDOR + "\n\nSalvar mesmo assim?")
  );
}

// ===== Configuração do programador de limpeza =====
function cfgLer(v) {
  try {
    const L = JSON.parse(v || "[]");
    return Array.isArray(L) ? L : [];
  } catch (e) {
    return [];
  }
}
const cfgTxt = (v) => cfgLer(v).map((x) => `${x.p}: ${x.v}`).join("; ");

function cfgAbrir(campo) {
  const ler = !podeEditar(cur),
    trava = ler ? " readonly" : "",
    linha = (x = {}) =>
      `<div class="row"><div class="g"><label>Parâmetro<input data-cp value="${esc(x.p)}"${trava}></label><label>Valor<input data-cv value="${esc(x.v)}"${trava}></label>${ler ? "" : '<button type="button" class="del" data-crm>Remover</button>'}</div></div>`,
    L = cfgLer(campo.value);
  abrirModal(
    `<h2>Configuração do programador</h2><div id="cfgl">${L.map(linha).join("")}</div>` +
      (ler
        ? L.length ? "" : '<p class="m">Nenhum parâmetro cadastrado.</p>'
        : '<p><button type="button" data-cadd>+ Adicionar parâmetro de configuração</button></p><p class="m">Feche a janela e toque em “Salvar cliente” para gravar.</p>'),
  );
  const box = $("#modal .mbox"),
    lista = $("#cfgl"),
    // grava a cada tecla: fechar a janela não perde o que foi digitado
    gravar = () => {
      const R = [...lista.children]
        .map((r) => ({
          p: r.querySelector("[data-cp]").value.trim(),
          v: r.querySelector("[data-cv]").value.trim(),
        }))
        .filter((x) => x.p || x.v);
      campo.value = R.length ? JSON.stringify(R) : "";
    };
  box.addEventListener("input", gravar);
  box.addEventListener("click", (e) => {
    if (e.target.closest("[data-cadd]")) {
      lista.insertAdjacentHTML("beforeend", linha());
      lista.lastElementChild.querySelector("input").focus();
    } else if (e.target.closest("[data-crm]")) {
      e.target.closest(".row").remove();
      gravar();
    }
  });
}
document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-cfg]");
  if (b) cfgAbrir(b.previousElementSibling);
});

// ===== Ficha em PDF (impressão do navegador, sem biblioteca) =====
// A ficha pode ser entregue ao produtor: dados de uso interno ficam de fora
const INTERNOS = /^(prioridade|perfil|assistencia|inservice|vendedor|p_.*_nos)$/;
const dlFicha = (F, v) => {
  const h = F.filter(([k]) => !INTERNOS.test(k) && v[k])
    .map(([k, l, t]) => `<dt>${esc(l)}</dt><dd>${esc(t == "j" ? cfgTxt(v[k]) : v[k])}</dd>`)
    .join("");
  return h && `<dl class="dl">${h}</dl>`;
};
function fichaHTML(c, imgs) {
  const secoes = S.map(([nome, F, l]) => {
    const h = l ? (c[l] || []).map((r) => dlFicha(F, r)).join("") : dlFicha(F, c);
    return h ? `<h2>${nome}</h2>${h}` : "";
  }).join("");
  return `<img class="flogo" src="logo.png" alt="Clínica da Ordenha"><h1>${esc(c.nome)}</h1>
<p>Ficha da propriedade · ${br(hoje())} · Responsável: ${esc(c.vendedor || "")}</p>${secoes}${
    imgs.length
      ? `<h2>Fotos do equipamento</h2><div class="ffotos">${imgs.map((f) => `<img src="${esc(f.img)}" alt="">`).join("")}</div>`
      : ""
  }`;
}

function gerarFicha() {
  if ($("#fst")?.textContent.startsWith("Carregando"))
    return alert("Aguarde as fotos carregarem.");
  $("#ficha")?.remove();
  const d = document.createElement("div");
  d.id = "ficha";
  d.innerHTML = fichaHTML(cur, fotos);
  document.body.appendChild(d);
  const titulo = document.title;
  document.title = "Ficha - " + cur.nome; // vira o nome sugerido do PDF
  addEventListener(
    "afterprint",
    () => {
      document.title = titulo;
      d.remove();
    },
    { once: true },
  );
  print();
}

// Botão na ficha de um cliente já salvo (usa os dados salvos, não o que está sendo digitado)
function fichaBotao() {
  if (cur.id)
    $("#f .act").insertAdjacentHTML(
      "beforeend",
      `<button type="button" data-ficha>${ic("file")}Ficha em PDF</button>`,
    );
}
document.addEventListener("click", (e) => {
  if (e.target.closest("[data-ficha]")) gerarFicha();
});
