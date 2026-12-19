// Fotos do equipamento: ficam em clientes/{id}/fotos, um documento por foto (JPEG comprimido no aparelho).
// Subcoleção: salvar o cliente não apaga as fotos, e ao transferir o cliente elas vão junto.
let fotos = [],
  fotosOff = null,
  fotosNovas = [], // fotos de um cliente ainda não salvo (ficam na memória até salvar)
  fotosDono = null;

const fotosCol = (cid) => fbdb.collection("clientes").doc(cid).collection("fotos");
const fotosKey = (cid) => KEY + "_fotos_" + cid; // modo ?local=1

function fotosParar() {
  if (fotosOff) fotosOff();
  fotosOff = null;
  fotos = [];
}

function fotosMontar() {
  const el = $("#fotos");
  if (!el) return;
  if (fotosDono !== cur) {
    fotosNovas = [];
    fotosDono = cur;
  }
  el.innerHTML =
    "<summary><h2>" + ic("camera") + "Fotos do equipamento</h2></summary><div class=\"sb\">" +
    (podeEditar(cur)
      ? `<p class="fbot"><button type="button" data-fpick="fcam">${ic("camera")}Tirar foto</button><button type="button" data-fpick="fgal">${ic("image")}Escolher da galeria</button></p>
 <input type="file" id="fcam" accept="image/*" capture="environment" hidden><input type="file" id="fgal" accept="image/*" multiple hidden>`
      : "") +
    '<p id="fst" class="m" role="status">Carregando fotos…</p><div id="flista" class="fotos"></div></div>';
  if (!cur.id) {
    fotos = fotosNovas;
    return fotosDesenhar();
  }
  if (LOCAL) {
    try {
      fotos = JSON.parse(localStorage.getItem(fotosKey(cur.id)) || "[]");
    } catch (e) {}
    return fotosDesenhar();
  }
  fotosOff = fotosCol(cur.id).onSnapshot(
    { includeMetadataChanges: true },
    (s) => {
      fotos = s.docs.map((d) => ({ ...d.data(), id: d.id, pendente: d.metadata.hasPendingWrites }));
      fotosDesenhar();
    },
    (e) => {
      console.error("fotos", e);
      $("#fst").textContent = "Não foi possível carregar as fotos (" + e.code + ").";
    },
  );
}

function fotosDesenhar() {
  const el = $("#flista");
  if (!el) return;
  fotos.sort((a, b) => a.criado_em.localeCompare(b.criado_em));
  $("#fst").textContent = fotos.length
    ? "Toque numa foto para ampliar." + (cur.id ? "" : " Elas serão salvas junto com o cliente.")
    : "Nenhuma foto adicionada.";
  el.innerHTML = fotos
    .map((f) => {
      const quando = br(f.criado_em.slice(0, 10));
      return `<figure><img src="${esc(f.img)}" alt="Foto do equipamento, ${quando}" data-fver="${f.id}" tabindex="0"><figcaption>${quando}${f.pendente ? " · aguardando envio" : ""}</figcaption>${podeEditar(cur) ? `<button type="button" class="del" data-fdel="${f.id}">Excluir</button>` : ""}</figure>`;
    })
    .join("");
}

// Reduz a foto no próprio aparelho até caber com folga no limite de 1 MB por documento
async function comprimir(file) {
  const url = URL.createObjectURL(file),
    img = new Image();
  try {
    img.src = url;
    await img.decode();
    let out = "";
    for (const lado of [1280, 1024, 800, 640]) {
      const k = Math.min(1, lado / Math.max(img.width, img.height)),
        c = document.createElement("canvas");
      c.width = Math.round(img.width * k);
      c.height = Math.round(img.height * k);
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      out = c.toDataURL("image/jpeg", 0.7);
      if (out.length <= 270000) break; // cerca de 200 KB
    }
    if (out.length > 400000) throw new Error("imagem grande demais"); // mesmo limite do firestore.rules
    return out;
  } finally {
    URL.revokeObjectURL(url);
  }
}

const fotosGravarLocal = (cid, L) => localStorage.setItem(fotosKey(cid), JSON.stringify(L));

async function fotosAdicionar(files) {
  const cid = cur.id, // se o usuário sair da tela durante a compressão, a foto continua indo para o cliente certo
    alvo = cur;
  for (const file of files) {
    try {
      const f = { img: await comprimir(file), criado_em: new Date().toISOString() };
      if (!cid) {
        if (cur !== alvo) return; // saiu do cadastro novo: descarta
        fotosNovas.push({ ...f, id: uid() });
        fotos = fotosNovas;
        fotosDesenhar();
      } else if (LOCAL) {
        const L = JSON.parse(localStorage.getItem(fotosKey(cid)) || "[]");
        L.push({ ...f, id: uid() });
        fotosGravarLocal(cid, L);
        if (cur && cur.id == cid) {
          fotos = L;
          fotosDesenhar();
        }
      } else
        // sem await: offline a promessa só termina quando a conexão volta
        fotosCol(cid)
          .doc(uid())
          .set(f)
          .catch((e) => alert("Não foi possível salvar a foto: " + e.message));
    } catch (e) {
      alert("Não foi possível processar a foto: " + e.message);
    }
  }
}

function fotosApagar(cid, id) {
  if (!cid) {
    fotosNovas = fotosNovas.filter((f) => f.id != id);
    fotos = fotosNovas;
    return fotosDesenhar();
  }
  if (LOCAL) {
    fotos = fotos.filter((f) => f.id != id);
    fotosGravarLocal(cid, fotos);
    return fotosDesenhar();
  }
  fotosCol(cid)
    .doc(id)
    .delete()
    .catch((e) => alert("Não foi possível excluir a foto: " + e.message));
}

// Cliente novo: grava as fotos da memória logo depois de Dados.salvar("clientes", ...), na mesma ordem
function fotosSalvarNovas(cid) {
  const L = fotosNovas;
  fotosNovas = [];
  if (!L.length) return;
  if (LOCAL) return fotosGravarLocal(cid, L);
  L.forEach(({ id, ...f }) =>
    fotosCol(cid)
      .doc(id)
      .set(f)
      .catch((e) => alert("Não foi possível salvar a foto: " + e.message)),
  );
}

// Chamar ANTES de excluir o cliente (as regras consultam o dono no documento do cliente)
// shortcut: apaga só as fotos já carregadas na tela; para garantia total, usar uma Cloud Function
const fotosApagarTodas = (cid) => [...fotos].forEach((f) => fotosApagar(cid, f.id));

const fotoVer = (id) => {
  const f = fotos.find((x) => x.id == id);
  if (f) abrirModal(`<img class="fgrande" src="${esc(f.img)}" alt="Foto do equipamento ampliada">`);
};

document.addEventListener("click", (e) => {
  const d = (e.target.closest("[data-fpick],[data-fver],[data-fdel]") || e.target).dataset;
  if (d.fpick) $("#" + d.fpick).click();
  else if (d.fver) fotoVer(d.fver);
  else if (d.fdel && confirm("Excluir esta foto?")) fotosApagar(cur.id, d.fdel);
});
document.addEventListener("keydown", (e) => {
  if (e.key == "Enter" && e.target.dataset.fver) {
    e.preventDefault();
    fotoVer(e.target.dataset.fver);
  }
});
document.addEventListener("change", (e) => {
  if (e.target.id == "fcam" || e.target.id == "fgal") {
    fotosAdicionar([...e.target.files]);
    e.target.value = "";
  }
});
