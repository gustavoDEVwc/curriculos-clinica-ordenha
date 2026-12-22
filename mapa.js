// Mapa dos clientes (Leaflet + OpenStreetMap), com filtro por cidade e vendedor
const mf = { cidade: "", vendedor: "" };
const COR_PRIO = { A: "#0a4fb0", B: "#00a3e0", C: "#f59e0b", D: "#8a94a6" };
let mapa = null,
  pontos = null;

// Coordenadas do cadastro; null se vazias ou inválidas
function coord(c) {
  const [la, ln] = [c.gps_lat, c.gps_lng].map((v) =>
    parseFloat(String(v ?? "").replace(",", ".")),
  );
  return Math.abs(la) <= 90 && Math.abs(ln) <= 180 ? [la, ln] : null;
}

function abrirMapa() {
  if (typeof L == "undefined")
    return alert("O mapa precisa de internet para carregar. Reconecte e recarregue a página.");
  const unicos = (k) => [...new Set(DB.clientes.map((c) => c[k]).filter(Boolean))].sort();
  const d = document.createElement("div");
  d.id = "mapa";
  d.innerHTML = `<div class="mtopo"><button type="button" data-mfechar>← Clientes</button>
 ${fsel("mfc", "Cidade", unicos("cidade"), mf.cidade)}${fsel("mfv", "Vendedor", unicos("vendedor"), mf.vendedor)}
 <p id="minfo" class="m" role="status"></p></div><div id="mtela"></div>`;
  document.body.appendChild(d);
  mapa = L.map("mtela").setView([-24.72, -53.74], 9); // Oeste do Paraná
  L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom: 19,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
  }).addTo(mapa);
  pontos = L.featureGroup().addTo(mapa);
  desenharPontos();
}

function desenharPontos() {
  const F = DB.clientes.filter(
      (c) =>
        (!mf.cidade || c.cidade == mf.cidade) &&
        (!mf.vendedor || c.vendedor == mf.vendedor),
    ),
    comGps = F.filter(coord);
  pontos.clearLayers();
  comGps.forEach((c) => {
    const [la, ln] = coord(c),
      p = document.createElement("div");
    p.innerHTML = `<b>${esc(c.nome)}</b><br>${esc(c.cidade)} · prioridade ${esc(c.prioridade || "—")}<br>${esc(c.vendedor || "")}
 <p><button type="button">Abrir ficha</button> <a href="https://www.google.com/maps/dir/?api=1&destination=${la},${ln}" target="_blank" rel="noopener">Como chegar</a></p>`;
    p.querySelector("button").onclick = () => {
      fecharMapa();
      cur = c;
      render();
    };
    L.circleMarker([la, ln], {
      radius: 9,
      color: "#fff",
      weight: 2,
      fillColor: COR_PRIO[c.prioridade] || COR_PRIO.D,
      fillOpacity: 1,
    })
      .bindPopup(p)
      .addTo(pontos);
  });
  const sem = F.length - comGps.length;
  $("#minfo").textContent =
    `${comGps.length} no mapa` + (sem ? ` · ${sem} sem localização` : "");
  mapa.invalidateSize(); // o texto acima muda a altura do mapa
  if (comGps.length)
    mapa.fitBounds(pontos.getBounds(), { padding: [30, 30], maxZoom: 14, animate: false });
}

function fecharMapa() {
  if (!mapa) return;
  mapa.remove();
  mapa = null;
  $("#mapa").remove();
}

document.addEventListener("click", (e) => {
  if (e.target.closest("[data-mapa]")) abrirMapa();
  else if (e.target.closest("[data-mfechar]")) fecharMapa();
});
document.addEventListener("change", (e) => {
  if (e.target.id == "mfc") mf.cidade = e.target.value;
  else if (e.target.id == "mfv") mf.vendedor = e.target.value;
  else return;
  desenharPontos();
});
