/* ---------------------------------------------------------------
   Saltoki OS — tab "Proveedores" del panel.
   Los proveedores son compartidos entre los 4 locales (a confirmar
   con el cliente si en realidad cada local compra por su cuenta).
------------------------------------------------------------------ */

PANEL_TABS.push({ id: "proveedores", label: "Proveedores" });
PANEL_RENDERERS.proveedores = function renderProveedores(el) {
  el.innerHTML = `
    <div class="view-head">
      <div>
        <h2>Proveedores</h2>
        <p class="sub">Compartidos entre los 4 locales — datos de ejemplo, a confirmar.</p>
      </div>
      <button type="button" class="btn btn--primary" id="btnNuevoProveedor">+ Agregar proveedor</button>
    </div>
    <div class="prov-grid">
      ${state.proveedores.map(proveedorCardHtml).join("")}
    </div>
  `;
  el.querySelector("#btnNuevoProveedor").addEventListener("click", () => abrirModalProveedor(el));
  el.querySelectorAll("[data-compra]").forEach((b) => b.addEventListener("click", () => abrirModalCompra(b.dataset.compra, el)));
  el.querySelectorAll("[data-delprov]").forEach((b) => b.addEventListener("click", () => {
    const prov = state.proveedores.find((p) => p.id === b.dataset.delprov);
    if (!confirm(`¿Borrar proveedor "${prov.nombre}"?`)) return;
    state.proveedores = state.proveedores.filter((p) => p.id !== prov.id);
    saveState();
    toast("Proveedor borrado", "info");
    PANEL_RENDERERS.proveedores(el);
  }));
};

function proveedorCardHtml(p) {
  const compras = (p.compras || []).slice().sort((a, b) => new Date(b.fecha) - new Date(a.fecha));
  return `
    <div class="prov-card">
      <div class="prov-card__head">
        <h3>${p.nombre}</h3>
        <button type="button" class="link-btn link-btn--danger" data-delprov="${p.id}">Borrar</button>
      </div>
      <a class="prov-card__tel" href="tel:${p.telefono.replace(/\s/g, "")}">☎ ${p.telefono}</a>
      <p class="prov-card__insumo">Suele proveer: ${p.insumoHabitual}</p>
      <div class="prov-card__compras">
        <h4>Últimas compras</h4>
        ${compras.length ? `
          <table class="compras-table">
            <thead><tr><th>Fecha</th><th>Insumo</th><th>Cant.</th><th>Precio</th></tr></thead>
            <tbody>
              ${compras.map((c) => `<tr><td class="mono">${fmtFecha(c.fecha)}</td><td>${c.insumo}</td><td class="mono">${c.cantidad} ${c.unidad}</td><td class="mono">${fmtDinero(c.precio)}</td></tr>`).join("")}
            </tbody>
          </table>
        ` : `<p class="empty-cell">Sin compras registradas.</p>`}
      </div>
      <button type="button" class="link-btn" data-compra="${p.id}">+ Agregar compra</button>
    </div>
  `;
}

function abrirModalProveedor(panelEl) {
  openModal(
    `<div class="form-modal">
      <h3>Agregar proveedor</h3>
      <div class="field"><label>Nombre</label><input type="text" id="pNombre" /></div>
      <div class="field"><label>Teléfono</label><input type="text" id="pTelefono" placeholder="+34 600 00 00 00" /></div>
      <div class="field"><label>Qué suele proveer</label><input type="text" id="pInsumo" placeholder="Ej: verduras y patatas" /></div>
      <div class="modal-actions">
        <button type="button" class="btn btn--ghost" id="pCancel">Cancelar</button>
        <button type="button" class="btn btn--primary" id="pGuardar">Guardar</button>
      </div>
    </div>`,
    (box) => {
      box.querySelector("#pCancel").addEventListener("click", closeModal);
      box.querySelector("#pGuardar").addEventListener("click", () => {
        const nombre = box.querySelector("#pNombre").value.trim();
        if (!nombre) { toast("Ponele un nombre al proveedor", "warn"); return; }
        state.proveedores.push({
          id: uid("prov"), nombre,
          telefono: box.querySelector("#pTelefono").value.trim() || "—",
          insumoHabitual: box.querySelector("#pInsumo").value.trim() || "—",
          compras: [],
        });
        saveState();
        closeModal();
        toast("Proveedor agregado", "good");
        PANEL_RENDERERS.proveedores(panelEl);
      });
    }
  );
}

function abrirModalCompra(proveedorId, panelEl) {
  const proveedor = state.proveedores.find((p) => p.id === proveedorId);
  openModal(
    `<div class="form-modal">
      <h3>Nueva compra — ${proveedor.nombre}</h3>
      <div class="field"><label>Insumo</label><input type="text" id="cInsumo" placeholder="Ej: Patatas" /></div>
      <div class="field-row">
        <div class="field"><label>Cantidad</label><input type="number" min="0" step="any" id="cCantidad" /></div>
        <div class="field"><label>Unidad</label><input type="text" id="cUnidad" placeholder="kg, litro..." /></div>
      </div>
      <div class="field"><label>Precio total (€)</label><input type="number" min="0" step="any" id="cPrecio" /></div>
      <div class="modal-actions">
        <button type="button" class="btn btn--ghost" id="cCancel">Cancelar</button>
        <button type="button" class="btn btn--primary" id="cGuardar">Guardar</button>
      </div>
    </div>`,
    (box) => {
      box.querySelector("#cCancel").addEventListener("click", closeModal);
      box.querySelector("#cGuardar").addEventListener("click", () => {
        const insumo = box.querySelector("#cInsumo").value.trim();
        if (!insumo) { toast("Indicá qué insumo se compró", "warn"); return; }
        proveedor.compras.push({
          fecha: new Date().toISOString(),
          insumo,
          cantidad: Number(box.querySelector("#cCantidad").value) || 0,
          unidad: box.querySelector("#cUnidad").value.trim() || "unidad",
          precio: Number(box.querySelector("#cPrecio").value) || 0,
        });
        saveState();
        closeModal();
        toast("Compra registrada", "good");
        PANEL_RENDERERS.proveedores(panelEl);
      });
    }
  );
}
