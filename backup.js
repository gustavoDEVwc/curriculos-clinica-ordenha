// Backup completo (só gestor): dados, fotos e configurações em um único .json
const BKP = () => KEY + "_ultimo_backup"; // data do último backup neste aparelho

function blocoBackup() {
  if (!Auth.gestor) return "";
  let u = "";
  try {
    u = localStorage.getItem(BKP()) || "";
  } catch (e) {}
  const atrasado = !u || Date.now() - new Date(u + "T12:00") > 7 * 864e5;
  return `<h2>Backup</h2><p class="m">Clientes, visitas, orçamentos, fotos e configurações. Faça toda semana e guarde fora deste aparelho.</p>
 <p${atrasado ? ' style="color:var(--w)"' : ""}>${u ? "Último backup neste aparelho: " + br(u) : "Nenhum backup feito neste aparelho."}</p>
 <p><button data-act="json">${ic("download")}Baixar backup (.json)</button></p><label>Restaurar backup<input type="file" id="imp" accept=".json"></label>`;
}

async function fotosDoCliente(cid) {
  if (LOCAL) return JSON.parse(localStorage.getItem(fotosKey(cid)) || "[]");
  // "server": sem internet dá erro, em vez de gerar um backup sem fotos
  const s = await fotosCol(cid).get({ source: "server" });
  return s.docs.map((d) => ({ ...d.data(), id: d.id }));
}

async function baixarBackup(btn) {
  btn.disabled = true;
  try {
    const fotos = {};
    for (let i = 0; i < DB.clientes.length; i += 10) // 10 clientes por vez
      await Promise.all(
        DB.clientes.slice(i, i + 10).map(async (c) => {
          const L = await fotosDoCliente(c.id);
          if (L.length) fotos[c.id] = L;
        }),
      );
    // shortcut: tudo num único JSON na memória; rever se passar de algumas centenas de fotos
    const o = {
      clientes: DB.clientes,
      visitas: DB.visitas,
      orcamentos: DB.orcamentos,
      fotos,
      config: { metas: METAS, listas: listasParaSalvar(), vendedores: Auth.lista },
    };
    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob([JSON.stringify(o)], { type: "application/json" }),
    );
    a.download = `backup_clinica_ordenha_${hoje()}.json`;
    a.click();
    try {
      localStorage.setItem(BKP(), hoje());
    } catch (e) {}
    if (tab == "exp") render(true);
  } catch (e) {
    alert("Backup não gerado (verifique a internet): " + e.message);
  } finally {
    btn.disabled = false;
  }
}

async function restaurarBackup(file) {
  if (!Auth.gestor) return;
  let o;
  try {
    o = JSON.parse(await file.text());
    if (!Array.isArray(o.clientes)) throw 0;
  } catch (e) {
    return alert("Arquivo de backup inválido.");
  }
  if (!LOCAL && !navigator.onLine)
    return alert("Conecte-se à internet para restaurar.");
  if (!confirm("Importar os dados do backup? Itens com o mesmo id serão atualizados."))
    return;
  try {
    ["clientes", "visitas", "orcamentos"].forEach((k) =>
      (o[k] || []).forEach((x) =>
        Dados.salvar(k, { ...x, owner: x.owner || Auth.user.uid }),
      ),
    );
    Dados.migrar();
    const cf = o.config; // backups antigos não têm config nem fotos
    if (cf) {
      if (cf.metas) Dados.salvarMetas(cf.metas);
      if (cf.listas) {
        aplicarListas(cf.listas);
        Dados.salvarListas(cf.listas);
      }
      if (cf.vendedores) Dados.salvarConfig(cf.vendedores);
    }
    for (const [cid, L] of Object.entries(o.fotos || {})) {
      const atuais = await fotosDoCliente(cid),
        ids = new Set(atuais.map((f) => f.id)),
        novas = L.filter((f) => !ids.has(f.id)); // as regras não permitem regravar foto
      if (LOCAL)
        localStorage.setItem(fotosKey(cid), JSON.stringify([...atuais, ...novas]));
      else
        await Promise.all(
          novas.map(({ id, img, criado_em }) =>
            fotosCol(cid).doc(id).set({ img, criado_em }),
          ),
        );
    }
    render();
    alert("Backup importado.");
  } catch (e) {
    alert("A restauração parou no meio: " + e.message + "\nRode de novo com o mesmo arquivo.");
  }
}
