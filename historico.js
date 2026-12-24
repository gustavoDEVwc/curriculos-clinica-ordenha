// Histórico de alterações do cadastro: coleção "historico" (só o gestor lê; ninguém edita ou apaga)
const histKey = KEY + "_hist"; // modo ?local=1
const texto = (c, F) => F.map(([k, l, t]) => (c[k] ? `${l}: ${t == "j" ? cfgTxt(c[k]) : c[k]}` : "")).filter(Boolean).join(", ");

// Lista o que mudou entre o cadastro antigo e o novo
function diferencas(antes, depois) {
  return S.flatMap(([nome, F, l]) => {
    if (l) {
      const [de, para] = [antes, depois].map((c) => (c[l] || []).map((r) => texto(r, F)).join(" | "));
      return de == para ? [] : [{ campo: nome, de, para }];
    }
    return F.map(([k, rotulo, t]) => {
      const [de, para] = [antes, depois].map((c) =>
        t == "j" ? cfgTxt(c[k]) : String(c[k] ?? ""),
      );
      return { campo: rotulo, de, para };
    }).filter((m) => m.de != m.para);
  });
}

// Chamar ANTES de excluir e DEPOIS de salvar (as regras consultam o dono no documento do cliente)
function registrar(acao, c, mudancas = []) {
  const h = {
    cliente_id: c.id,
    cliente_nome: c.nome || "",
    acao,
    mudancas,
    uid: Auth.user.uid,
    por: (Auth.user.email || "").toLowerCase(),
  };
  if (LOCAL) {
    const L = JSON.parse(localStorage.getItem(histKey) || "[]");
    L.push({ ...h, em: new Date().toISOString() });
    return localStorage.setItem(histKey, JSON.stringify(L.slice(-500)));
  }
  fbdb
    .collection("historico")
    .add({ ...h, em: firebase.firestore.FieldValue.serverTimestamp() }) // hora do servidor
    .catch((e) => console.error("historico", e));
}

function historico(antes, depois) {
  if (!antes.id) return registrar("criou", depois);
  const m = diferencas(antes, depois);
  if (m.length) registrar("alterou", depois, m);
}

async function verHistorico(c) {
  let L;
  try {
    L = LOCAL
      ? JSON.parse(localStorage.getItem(histKey) || "[]").filter((h) => h.cliente_id == c.id)
      : (await fbdb.collection("historico").where("cliente_id", "==", c.id).get()).docs.map((d) => {
          const h = d.data({ serverTimestamps: "estimate" });
          return { ...h, em: h.em.toDate().toISOString() };
        });
  } catch (e) {
    return alert("Não foi possível carregar o histórico: " + e.message);
  }
  L.sort((a, b) => b.em.localeCompare(a.em));
  abrirModal(
    `<h2>Histórico</h2><p class="m">${esc(c.nome)}</p>` +
      (L.map(
        (h) =>
          `<h3>${new Date(h.em).toLocaleString("pt-BR")} · ${esc(h.acao)}</h3><p class="m">${esc(h.por)}</p>` +
          h.mudancas
            .map((m) => `<p class="info"><b>${esc(m.campo)}:</b> ${esc(m.de || "(vazio)")} → ${esc(m.para || "(vazio)")}</p>`)
            .join(""),
      ).join("") || "<p>Nenhuma alteração registrada ainda.</p>"),
  );
}

function historicoBotao() {
  if (cur.id && Auth.gestor)
    $("#f .act").insertAdjacentHTML("beforeend", '<button type="button" data-hist>Histórico</button>');
}
document.addEventListener("click", (e) => {
  if (e.target.closest("[data-hist]")) verHistorico(cur);
});
