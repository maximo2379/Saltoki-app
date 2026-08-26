/* ---------------------------------------------------------------
   Saltoki OS — shell: estado, persistencia, router, kit de UI.
------------------------------------------------------------------ */

const STORAGE_KEY = "saltoki_os_v1";
const PANEL_TABS = []; // cada módulo (fichaje/stock/proveedores) se registra acá
const PANEL_RENDERERS = {}; // tabId -> función de render

let state = null;

/** Estado de sesión/navegación — a propósito NO se persiste: una tablet compartida
 *  siempre debe volver a la pantalla de entrada al recargar. */
let ui = { vista: "entrada", kioscoLocalId: null, sesion: null, panelTab: "inicio" };

function buildInitialState() {
  const empleados = buildEmpleadosSeed();
  const { insumos, movimientos } = buildInsumosYMovimientosSeed();
  const proveedores = buildProveedoresSeed();
  return { empleados, insumos, movimientos, proveedores, fichajes: [] };
}

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return buildInitialState();
    const parsed = JSON.parse(raw);
    ["empleados", "insumos", "movimientos", "proveedores", "fichajes"].forEach((k) => {
      if (!Array.isArray(parsed[k])) parsed[k] = [];
    });
    return parsed;
  } catch (e) {
    return buildInitialState();
  }
}

function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

function reiniciarDatosDeEjemplo() {
  if (!confirm("¿Reiniciar todos los datos de ejemplo? Se pierde lo cargado en esta demo.")) return;
  state = buildInitialState();
  saveState();
  ui = { vista: "entrada", kioscoLocalId: null, sesion: null, panelTab: "inicio" };
  router();
}

/* ---------------- Helpers compartidos ---------------- */

function empleadosDeLocal(localId) {
  return state.empleados.filter((e) => e.localId === localId && e.estado === "Activo");
}

function avatarInicial(nombre) {
  return (nombre || "?").trim().charAt(0).toUpperCase();
}

function fmtHora(iso) {
  return new Date(iso).toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" });
}
function fmtFecha(iso) {
  return new Date(iso).toLocaleDateString("es-ES", { day: "2-digit", month: "2-digit", year: "numeric" });
}
function fmtDinero(n) {
  return (Number(n) || 0).toLocaleString("es-ES", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " €";
}

/* ---------------- Toast + Modal ---------------- */

function toast(mensaje, tono) {
  const el = document.createElement("div");
  el.className = "toast toast--" + (tono || "info");
  el.textContent = mensaje;
  document.getElementById("toasts").appendChild(el);
  requestAnimationFrame(() => el.classList.add("is-visible"));
  setTimeout(() => {
    el.classList.remove("is-visible");
    setTimeout(() => el.remove(), 250);
  }, 2600);
}

function openModal(innerHtml, onMount) {
  const overlay = document.getElementById("modalOverlay");
  const box = document.getElementById("modalBox");
  box.innerHTML = innerHtml;
  overlay.classList.add("is-visible");
  if (onMount) onMount(box);
  overlay.onclick = (e) => { if (e.target === overlay) closeModal(); };
}
function closeModal() {
  document.getElementById("modalOverlay").classList.remove("is-visible");
  document.getElementById("modalBox").innerHTML = "";
}

/** PIN mock: en esta demo cualquier PIN de 4 dígitos sirve — la validación real
 *  llega con el backend. Sirve para simular el flujo de "cada uno tiene su cuenta". */
function pedirPin(titulo, onOk) {
  openModal(
    `<div class="pin-modal">
      <h3>${titulo}</h3>
      <p class="pin-hint">Demo: cualquier PIN de 4 dígitos funciona.</p>
      <input type="password" inputmode="numeric" maxlength="4" class="pin-input" id="pinInput" autofocus />
      <div class="pin-error" id="pinError" style="display:none;">Ingresá 4 dígitos.</div>
      <div class="modal-actions">
        <button type="button" class="btn btn--ghost" id="pinCancel">Cancelar</button>
        <button type="button" class="btn btn--primary" id="pinOk">Ingresar</button>
      </div>
    </div>`,
    (box) => {
      const input = box.querySelector("#pinInput");
      input.focus();
      const submit = () => {
        if (!/^\d{4}$/.test(input.value)) {
          box.querySelector("#pinError").style.display = "block";
          return;
        }
        closeModal();
        onOk();
      };
      box.querySelector("#pinOk").addEventListener("click", submit);
      box.querySelector("#pinCancel").addEventListener("click", closeModal);
      input.addEventListener("keydown", (e) => { if (e.key === "Enter") submit(); });
    }
  );
}

/* ---------------- Router ---------------- */

function router() {
  const app = document.getElementById("app");
  if (ui.vista !== "kiosco" && typeof detenerModoPantalla === "function") detenerModoPantalla();
  if (ui.vista === "entrada") return renderEntrada(app);
  if (ui.vista === "kiosco") return renderKiosco(app);
  if (ui.vista === "panel") return renderPanel(app);
}

function renderEntrada(app) {
  app.innerHTML = `
    <div class="entrada">
      <div class="entrada__brand">
        <span class="entrada__badge">DEMO</span>
        <h1>Saltoki OS</h1>
        <p>Elegí un local para fichar, o entrá como dueño.</p>
      </div>
      <div class="entrada__grid">
        ${LOCALES.map((l) => `
          <button type="button" class="local-tile" style="--local-color:${l.color}" data-local="${l.id}">
            <span class="local-tile__nombre">${l.nombre}</span>
            <span class="local-tile__sub">${empleadosDeLocal(l.id).length} personas</span>
          </button>
        `).join("")}
      </div>
      <button type="button" class="btn btn--owner" id="btnDueno">Acceso Dueño — los 4 locales</button>
    </div>
  `;
  app.querySelectorAll(".local-tile").forEach((btn) => {
    btn.addEventListener("click", () => {
      ui.vista = "kiosco";
      ui.kioscoLocalId = btn.dataset.local;
      router();
    });
  });
  app.querySelector("#btnDueno").addEventListener("click", () => {
    pedirPin("PIN de dueño", () => {
      ui.sesion = { rol: "dueno", localId: LOCALES[0].id, empleadoId: null, nombre: "Dueño" };
      ui.vista = "panel";
      ui.panelTab = "inicio";
      router();
    });
  });
}

function renderTopbar(app, opciones) {
  const local = localById(ui.sesion ? ui.sesion.localId : ui.kioscoLocalId);
  const puedeElegirLocal = ui.sesion && ui.sesion.rol === "dueno";
  return `
    <header class="topbar">
      <div class="topbar__local" style="--local-color:${local.color}">
        <span class="topbar__dot"></span>
        ${puedeElegirLocal
          ? `<select id="selectorLocal" class="topbar__select">
              ${LOCALES.map((l) => `<option value="${l.id}" ${l.id === local.id ? "selected" : ""}>${l.nombre}</option>`).join("")}
            </select>`
          : `<span class="topbar__localNombre">${local.nombre}</span>`}
      </div>
      <div class="topbar__right">
        ${opciones && opciones.rolLabel ? `<span class="badge badge--rol">${opciones.rolLabel}</span>` : ""}
        <button type="button" class="btn btn--ghost btn--sm" id="btnSalir">Salir</button>
      </div>
    </header>
  `;
}

function bindTopbar(app) {
  const sel = app.querySelector("#selectorLocal");
  if (sel) sel.addEventListener("change", () => { ui.sesion.localId = sel.value; router(); });
  app.querySelector("#btnSalir").addEventListener("click", () => {
    ui.vista = "entrada";
    ui.sesion = null;
    ui.kioscoLocalId = null;
    router();
  });
}

function renderPanel(app) {
  const rolLabel = ui.sesion.rol === "dueno" ? "Dueño" : "Gerente";
  app.innerHTML = `
    ${renderTopbar(app, { rolLabel })}
    <nav class="panel-tabs">
      ${PANEL_TABS.map((t) => `<button type="button" class="panel-tab ${ui.panelTab === t.id ? "is-active" : ""}" data-tab="${t.id}">${t.label}</button>`).join("")}
    </nav>
    <main class="panel-content" id="panelContent"></main>
  `;
  bindTopbar(app);
  app.querySelectorAll(".panel-tab").forEach((btn) => {
    btn.addEventListener("click", () => { ui.panelTab = btn.dataset.tab; router(); });
  });
  const renderer = PANEL_RENDERERS[ui.panelTab];
  if (renderer) renderer(document.getElementById("panelContent"));
}

/* ---------------- Tema claro/oscuro ---------------- */

const THEME_KEY = "saltoki_os_theme";

function aplicarTema(tema) {
  document.documentElement.setAttribute("data-theme", tema);
  localStorage.setItem(THEME_KEY, tema);
}

function toggleTema() {
  const actual = document.documentElement.getAttribute("data-theme") === "light" ? "light" : "dark";
  aplicarTema(actual === "light" ? "dark" : "light");
}

/* ---------------- Boot ---------------- */

document.addEventListener("DOMContentLoaded", () => {
  state = loadState();
  if (!localStorage.getItem(STORAGE_KEY)) saveState();
  router();
  const btnReset = document.getElementById("btnReset");
  if (btnReset) btnReset.addEventListener("click", reiniciarDatosDeEjemplo);
  const themeToggle = document.getElementById("themeToggle");
  if (themeToggle) themeToggle.addEventListener("click", toggleTema);
});
