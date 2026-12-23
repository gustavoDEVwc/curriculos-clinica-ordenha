// Filtros do Currículo do Cliente (somam com a busca e com "Meus clientes")
const fl = { ord_marca: "", cidade: "", prioridade: "", dias: "" };
let flAberto = false;

function passaFiltro(c) {
  if (["ord_marca", "cidade", "prioridade"].some((k) => fl[k] && c[k] != fl[k])) return false;
  if (!fl.dias) return true;
  // vendedor só enxerga as próprias visitas: não dá para julgar o cliente dos outros
  if (!Auth.gestor && c.owner != Auth.user.uid) return false;
  // mesma regra das notificações: sem visita, conta desde o cadastro
  const base = ultVisita(c) || (c.criado_em || "").slice(0, 10);
  return !base || dias(hoje(), base) >= +fl.dias;
}

const flTitulo = () => {
  const n = Object.values(fl).filter(Boolean).length;
  return "Filtros" + (n ? ` (${n})` : "");
};

function filtrosHTML() {
  const sel = (k, rotulo, opcoes) =>
    `<label>${rotulo}<select data-fl="${k}"><option value="">Todos</option>${[...new Set(opcoes)]
      .filter(Boolean)
      .map((o) => `<option${o == fl[k] ? " selected" : ""}>${esc(o)}</option>`)
      .join("")}</select></label>`;
  const daBase = (k) => DB.clientes.map((c) => c[k]).sort();
  return `<details id="flbox" class="box"${flAberto ? " open" : ""}><summary><b id="fltit">${flTitulo()}</b></summary><div class="g">
 ${sel("ord_marca", "Marca da ordenha", daBase("ord_marca"))}${sel("cidade", "Cidade", daBase("cidade"))}${sel("prioridade", "Prioridade", daBase("prioridade"))}
 <label>Sem visita há (dias)<input type="number" min="1" inputmode="numeric" data-fl="dias" value="${esc(fl.dias)}"></label>
 </div><p><button type="button" data-flimpar>Limpar filtros</button></p></details>`;
}

function flAplicar() {
  $("#fltit").textContent = flTitulo();
  $("#cards").innerHTML = cards();
}
document.addEventListener("input", (e) => {
  const k = e.target.dataset.fl;
  if (!k) return;
  fl[k] = e.target.value;
  flAplicar();
});
document.addEventListener("click", (e) => {
  if (!e.target.closest("[data-flimpar]")) return;
  Object.keys(fl).forEach((k) => (fl[k] = ""));
  document.querySelectorAll("[data-fl]").forEach((x) => (x.value = ""));
  flAplicar();
});
document.addEventListener(
  "toggle",
  (e) => {
    if (e.target.id == "flbox") flAberto = e.target.open;
  },
  true,
);
