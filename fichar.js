/* ---------------------------------------------------------------
   Saltoki OS — fichar.js: página standalone que abre el celular del
   empleado al escanear el QR de la pantalla del local. Independiente
   del shell.js de la app principal (no hay router ni sesión de gerente).
------------------------------------------------------------------ */

const root = document.getElementById("ficharApp");
const params = new URLSearchParams(location.search);
const localId = params.get("local");
const codigoUrl = params.get("codigo");

function avatarInicial(n) { return (n || "?").trim().charAt(0).toUpperCase(); }
function fmtHora(iso) { return new Date(iso).toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" }); }
function claveIdentidad(local) { return "saltoki_fichar_identidad_" + local; }

function toast(mensaje, tono) {
  const el = document.createElement("div");
  el.className = "toast toast--" + (tono || "info");
  el.textContent = mensaje;
  document.getElementById("toasts").appendChild(el);
  requestAnimationFrame(() => el.classList.add("is-visible"));
  setTimeout(() => { el.classList.remove("is-visible"); setTimeout(() => el.remove(), 250); }, 2600);
}

function openModal(html, onMount) {
  const overlay = document.getElementById("modalOverlay");
  const box = document.getElementById("modalBox");
  box.innerHTML = html;
  overlay.classList.add("is-visible");
  if (onMount) onMount(box);
  overlay.onclick = (e) => { if (e.target === overlay) closeModal(); };
}
function closeModal() {
  document.getElementById("modalOverlay").classList.remove("is-visible");
  document.getElementById("modalBox").innerHTML = "";
}

function pedirPin(titulo, onOk) {
  openModal(
    `<div class="pin-modal">
      <h3>${titulo}</h3>
      <p class="pin-hint">Primera vez en este celular — después no te lo vuelve a pedir.</p>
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
        if (!/^\d{4}$/.test(input.value)) { box.querySelector("#pinError").style.display = "block"; return; }
        closeModal();
        onOk();
      };
      box.querySelector("#pinOk").addEventListener("click", submit);
      box.querySelector("#pinCancel").addEventListener("click", closeModal);
      input.addEventListener("keydown", (e) => { if (e.key === "Enter") submit(); });
    }
  );
}

/* ---------------- Pantallas ---------------- */

function renderLoading() {
  root.innerHTML = `<div class="fichar-page__icon">⏳</div><h1>Verificando…</h1><p>Un segundo.</p>`;
}

function renderLocalInvalido() {
  root.innerHTML = `<div class="fichar-page__icon">⚠️</div><h1>Link no reconocido</h1><p>Volvé a escanear el QR que está en la pantalla del local.</p>`;
}

function renderErrorConexion() {
  root.innerHTML = `<div class="fichar-page__icon">📡</div><h1>No se pudo conectar</h1><p>Revisá que tu celular esté en la misma red WiFi que la pantalla del local, y volvé a intentar.</p>`;
}

function renderExpirado(local) {
  root.innerHTML = `
    <div class="fichar-page__icon">🔄</div>
    <h1>Este código venció</h1>
    <p>El QR de ${local.nombre} cambia cada cierto tiempo por seguridad. Escaneá el que está en pantalla ahora mismo.</p>
  `;
}

function renderElegirEmpleado(local) {
  const empleados = buildEmpleadosSeed().filter((e) => e.localId === local.id);
  root.innerHTML = `
    <h1>${local.nombre}</h1>
    <p>¿Quién sos?</p>
    <div class="fichar-grid">
      ${empleados.map((e) => `
        <div class="fichar-emp" data-emp="${e.id}" data-nombre="${e.nombre}">
          <span class="fichar-emp__avatar">${avatarInicial(e.nombre)}</span>
          <span class="fichar-emp__nombre">${e.nombre}</span>
          <span class="fichar-emp__puesto">${e.puesto}</span>
        </div>
      `).join("")}
    </div>
  `;
  root.querySelectorAll(".fichar-emp").forEach((tile) => {
    tile.addEventListener("click", () => {
      const empleadoId = tile.dataset.emp;
      const nombre = tile.dataset.nombre;
      pedirPin("PIN — " + nombre, () => {
        localStorage.setItem(claveIdentidad(local.id), JSON.stringify({ empleadoId, nombre }));
        registrarFichaje(local, { empleadoId, nombre });
      });
    });
  });
}

function renderConfirmar(local, identidad) {
  root.innerHTML = `
    <div class="fichar-page__icon">👋</div>
    <h1>Hola, ${identidad.nombre.split(" ")[0]}</h1>
    <p>${local.nombre}</p>
    <button type="button" class="btn btn--primary" id="btnFichar" style="padding:1rem 2rem; font-size:1.05rem;">Fichar entrada / salida</button>
    <p class="fichar-changeuser"><a href="#" id="btnCambiarUsuario" class="link-btn">¿No sos vos? Cambiar</a></p>
  `;
  root.querySelector("#btnFichar").addEventListener("click", () => registrarFichaje(local, identidad));
  root.querySelector("#btnCambiarUsuario").addEventListener("click", (e) => {
    e.preventDefault();
    localStorage.removeItem(claveIdentidad(local.id));
    renderElegirEmpleado(local);
  });
}

function renderExito(local, tipo, hora, nombre) {
  root.innerHTML = `
    <div class="fichar-success">${tipo === "entrada" ? "✅" : "👋"}</div>
    <h1>${tipo === "entrada" ? "Entrada registrada" : "Salida registrada"}</h1>
    <p>${nombre} — ${local.nombre} — ${fmtHora(hora)}</p>
    <p class="fichar-changeuser"><a href="#" id="btnOtro" class="link-btn">Fichar otra vez / cambiar de usuario</a></p>
  `;
  root.querySelector("#btnOtro").addEventListener("click", (e) => {
    e.preventDefault();
    init();
  });
}

/* ---------------- Lógica ---------------- */

async function registrarFichaje(local, identidad) {
  renderLoading();
  try {
    const res = await fetch("/api/fichar", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        localId: local.id, codigo: codigoUrl,
        empleadoId: identidad.empleadoId, empleadoNombre: identidad.nombre,
      }),
    });
    const data = await res.json();
    if (!data.ok) { renderExpirado(local); return; }
    renderExito(local, data.tipo, data.hora, identidad.nombre);
  } catch (e) {
    renderErrorConexion();
  }
}

async function init() {
  const local = LOCALES.find((l) => l.id === localId);
  if (!local) return renderLocalInvalido();
  renderLoading();
  try {
    const res = await fetch(`/api/verificar-codigo?local=${encodeURIComponent(localId)}&codigo=${encodeURIComponent(codigoUrl || "")}`);
    const data = await res.json();
    if (!data.valido) return renderExpirado(local);
  } catch (e) {
    return renderErrorConexion();
  }
  const guardado = localStorage.getItem(claveIdentidad(local.id));
  if (guardado) renderConfirmar(local, JSON.parse(guardado));
  else renderElegirEmpleado(local);
}

init();
