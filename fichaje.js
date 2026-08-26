/* ---------------------------------------------------------------
   Saltoki OS — Fichaje (kiosco público) + tabs "Inicio" y "Fichaje" del panel.
   Los fichajes viven en el servidor (no en localStorage) — es la única forma
   de que la tablet (PIN) y el celular del empleado (QR) vean lo mismo.
------------------------------------------------------------------ */

async function fichajesDeHoyLocal(localId) {
  try {
    const res = await fetch("/api/fichajes/" + localId);
    const data = await res.json();
    return data.fichajes || [];
  } catch (e) {
    return [];
  }
}

async function empleadosAdentroDeLocal(localId) {
  const fichajes = await fichajesDeHoyLocal(localId);
  const idsAdentro = new Set(fichajes.filter((f) => !f.salida).map((f) => f.empleadoId));
  return empleadosDeLocal(localId).filter((e) => idsAdentro.has(e.id));
}

async function toggleFichaje(empleado, localId) {
  const res = await fetch("/api/fichar-directo", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ localId, empleadoId: empleado.id, empleadoNombre: empleado.nombre }),
  });
  return res.json();
}

/* ---------------- Kiosco público ---------------- */

function empleadoTileHtml(e, adentroSet) {
  const adentro = adentroSet.has(e.id);
  const esGerente = e.rol === "gerente";
  return `
    <button type="button" class="emp-tile ${adentro ? "is-adentro" : ""} ${esGerente ? "is-gerente" : ""}" data-emp="${e.id}">
      <span class="emp-tile__avatar">${avatarInicial(e.nombre)}</span>
      <span class="emp-tile__nombre">${e.nombre}</span>
      <span class="emp-tile__puesto">${e.puesto}</span>
      <span class="emp-tile__estado">${adentro ? "● Adentro" : "○ Afuera"}</span>
      ${esGerente ? `<span class="emp-tile__gestion" data-gestion="${e.id}">Gestión →</span>` : ""}
    </button>
  `;
}

async function renderKiosco(app) {
  detenerModoPantalla();
  const local = localById(ui.kioscoLocalId);
  // El gerente siempre primero en la grilla, sin importar el orden en el que se hayan cargado los empleados.
  const empleados = empleadosDeLocal(local.id)
    .slice()
    .sort((a, b) => (a.rol === "gerente" ? 0 : 1) - (b.rol === "gerente" ? 0 : 1));

  app.innerHTML = `
    <div class="kiosco" style="--local-color:${local.color}">
      <header class="kiosco__header">
        <button type="button" class="btn btn--ghost btn--sm" id="btnVolver">← Cambiar de local</button>
        <h1>${local.nombre}</h1>
        <p>Tocá tu nombre para fichar entrada o salida.</p>
        <button type="button" class="btn btn--owner btn--sm" id="btnModoPantalla" style="margin-top:1rem;">📱 Fichar con el celular (QR)</button>
      </header>
      <div class="kiosco__grid" id="kioscoGrid">
        <p class="base-note">Cargando…</p>
      </div>
    </div>
  `;
  app.querySelector("#btnVolver").addEventListener("click", () => {
    ui.vista = "entrada";
    ui.kioscoLocalId = null;
    router();
  });
  app.querySelector("#btnModoPantalla").addEventListener("click", () => renderModoPantalla(app, local));

  const fichajes = await fichajesDeHoyLocal(local.id);
  const adentroSet = new Set(fichajes.filter((f) => !f.salida).map((f) => f.empleadoId));
  const grid = document.getElementById("kioscoGrid");
  if (!grid) return; // el usuario ya navegó a otra pantalla mientras esperábamos la respuesta
  grid.innerHTML = empleados.map((e) => empleadoTileHtml(e, adentroSet)).join("");

  grid.querySelectorAll(".emp-tile__gestion").forEach((link) => {
    link.addEventListener("click", (e) => {
      e.stopPropagation();
      const empleado = state.empleados.find((x) => x.id === link.dataset.gestion);
      pedirPin("PIN de gerente — " + empleado.nombre, () => {
        ui.sesion = { rol: "gerente", localId: local.id, empleadoId: empleado.id, nombre: empleado.nombre };
        ui.vista = "panel";
        ui.panelTab = "inicio";
        router();
      });
    });
  });
  grid.querySelectorAll(".emp-tile").forEach((tile) => {
    tile.addEventListener("click", () => {
      const empleado = state.empleados.find((x) => x.id === tile.dataset.emp);
      pedirPin("PIN — " + empleado.nombre, () => {
        toggleFichaje(empleado, local.id).then((r) => {
          toast(
            (r.tipo === "entrada" ? "Entrada" : "Salida") + " registrada — " + empleado.nombre + " — " + fmtHora(r.hora),
            r.tipo === "entrada" ? "good" : "info"
          );
          renderKiosco(app);
        });
      });
    });
  });
}

/* ---------------- Modo Pantalla (QR que rota) ---------------- */

let pantallaIntervalId = null;

function detenerModoPantalla() {
  if (pantallaIntervalId) {
    clearInterval(pantallaIntervalId);
    pantallaIntervalId = null;
  }
}

async function renderModoPantalla(app, local) {
  app.innerHTML = `
    <div class="kiosco pantalla-qr" style="--local-color:${local.color}">
      <header class="kiosco__header">
        <button type="button" class="btn btn--ghost btn--sm" id="btnVolverGrilla">← Volver a la grilla</button>
        <h1>${local.nombre}</h1>
        <p>Escaneá este código con la cámara de tu celular para fichar.</p>
      </header>
      <div class="pantalla-qr__box" id="qrBox">
        <p class="base-note">Generando código…</p>
      </div>
      <p class="pantalla-qr__vence" id="qrVence"></p>
      <p class="pantalla-qr__debug mono" id="qrDebug"></p>
    </div>
  `;
  app.querySelector("#btnVolverGrilla").addEventListener("click", () => {
    detenerModoPantalla();
    renderKiosco(app);
  });

  async function tick() {
    try {
      const res = await fetch("/api/codigo/" + local.id);
      const data = await res.json();
      // location.origin ya trae protocolo+host+puerto correctos, sea localhost, IP de LAN o el dominio de Render.
      const ficharUrl = location.origin + "/fichar.html?local=" + local.id + "&codigo=" + data.codigo;
      const qrImgUrl = "https://api.qrserver.com/v1/create-qr-code/?size=280x280&margin=10&data=" + encodeURIComponent(ficharUrl);
      const box = document.getElementById("qrBox");
      if (box) box.innerHTML = `<img src="${qrImgUrl}" width="280" height="280" alt="QR para fichar">`;
      const restante = Math.max(0, Math.round((data.expiraEn - Date.now()) / 1000));
      const venceEl = document.getElementById("qrVence");
      if (venceEl) venceEl.textContent = "Se renueva en " + restante + "s";
      const debugEl = document.getElementById("qrDebug");
      if (debugEl) debugEl.textContent = ficharUrl;
    } catch (e) {
      const box = document.getElementById("qrBox");
      if (box) box.innerHTML = `<p class="base-note">No se pudo generar el código — revisá la conexión.</p>`;
    }
  }
  tick();
  detenerModoPantalla();
  pantallaIntervalId = setInterval(tick, 5000);
}

/* ---------------- Panel: tab Inicio ---------------- */

PANEL_TABS.push({ id: "inicio", label: "Inicio" });
PANEL_RENDERERS.inicio = async function renderInicio(el) {
  const localId = ui.sesion.localId;
  const local = localById(localId);
  el.innerHTML = `<p class="base-note">Cargando…</p>`;

  const adentro = await empleadosAdentroDeLocal(localId);
  const criticos = insumosPorEstadoDeLocal(localId, ["sinStock", "critico"]);
  const bajos = insumosPorEstadoDeLocal(localId, ["bajo"]);

  if (ui.sesion.localId !== localId || ui.panelTab !== "inicio") return; // cambió de contexto mientras esperábamos

  el.innerHTML = `
    <div class="inicio-grid">
      <div class="stat-card">
        <span class="stat-card__label">Trabajando ahora en ${local.nombre}</span>
        <span class="stat-card__value">${adentro.length}</span>
        <span class="stat-card__sub">${adentro.map((e) => e.nombre.split(" ")[0]).join(", ") || "Nadie fichado"}</span>
      </div>
      <div class="stat-card ${criticos.length ? "stat-card--crit" : ""}">
        <span class="stat-card__label">Insumos sin stock / críticos</span>
        <span class="stat-card__value">${criticos.length}</span>
        <span class="stat-card__sub">${criticos.map((p) => p.nombre).join(", ") || "Todo en orden"}</span>
      </div>
      <div class="stat-card ${bajos.length ? "stat-card--warn" : ""}">
        <span class="stat-card__label">Insumos con stock bajo</span>
        <span class="stat-card__value">${bajos.length}</span>
        <span class="stat-card__sub">${bajos.map((p) => p.nombre).join(", ") || "Todo en orden"}</span>
      </div>
    </div>
    <div class="base-note">
      <p>Vista de demo — datos de ejemplo. ${ui.sesion.rol === "dueno" ? "Como dueño podés cambiar de local arriba." : "Estás viendo solo " + local.nombre + "."}</p>
    </div>
  `;
};

/* ---------------- Panel: tab Fichaje (gestión) ---------------- */

PANEL_TABS.push({ id: "fichaje", label: "Fichaje" });
PANEL_RENDERERS.fichaje = async function renderFichajePanel(el) {
  const localId = ui.sesion.localId;
  el.innerHTML = `<p class="base-note">Cargando…</p>`;

  const registros = await fichajesDeHoyLocal(localId);

  if (ui.sesion.localId !== localId || ui.panelTab !== "fichaje") return;

  el.innerHTML = `
    <div class="view-head">
      <h2>Fichaje de hoy — ${localById(localId).nombre}</h2>
      <p class="sub">${fmtFecha(new Date().toISOString())}</p>
    </div>
    <div class="table-wrap">
      <table>
        <thead><tr><th>Empleado</th><th>Puesto</th><th>Entrada</th><th>Salida</th><th>Estado</th></tr></thead>
        <tbody>
          ${registros.length ? registros.map((f) => {
            const emp = state.empleados.find((e) => e.id === f.empleadoId);
            return `<tr>
              <td>${f.empleadoNombre || (emp ? emp.nombre : "—")}</td>
              <td>${emp ? emp.puesto : "—"}</td>
              <td class="mono">${fmtHora(f.entrada)}</td>
              <td class="mono">${f.salida ? fmtHora(f.salida) : "—"}</td>
              <td>${f.salida ? `<span class="badge muted">Cerrado</span>` : `<span class="badge good">Adentro</span>`}</td>
            </tr>`;
          }).join("") : `<tr><td colspan="5" class="empty-cell">Todavía nadie fichó hoy en este local.</td></tr>`}
        </tbody>
      </table>
    </div>
  `;
};
