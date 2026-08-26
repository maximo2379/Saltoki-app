/* ---------------------------------------------------------------
   Saltoki OS — Stock: ledger de movimientos + tab "Stock" del panel.
   El stock NUNCA es un campo — siempre se calcula sumando movimientos.
------------------------------------------------------------------ */

function calcularStockActual(insumoId) {
  return state.movimientos
    .filter((m) => m.insumoId === insumoId)
    .reduce((total, m) => total + m.cantidad, 0);
}

function estadoStock(insumo) {
  const stock = calcularStockActual(insumo.id);
  if (stock <= 0) return "sinStock";
  if (stock <= insumo.stockMinimo) return "critico";
  if (stock <= insumo.stockMinimo * 1.5) return "bajo";
  return "saludable";
}

function necesidadReposicion(insumo) {
  return Math.max(insumo.stockObjetivo - calcularStockActual(insumo.id), 0);
}

function insumosDeLocal(localId) {
  return state.insumos.filter((i) => i.localId === localId);
}

function insumosPorEstadoDeLocal(localId, estados) {
  return insumosDeLocal(localId).filter((i) => estados.includes(estadoStock(i)));
}

const ESTADO_LABEL = {
  sinStock: "Sin stock",
  critico: "Crítico",
  bajo: "Bajo",
  saludable: "Saludable",
};
const ESTADO_TONO = {
  sinStock: "crit",
  critico: "crit",
  bajo: "warn",
  saludable: "good",
};

function estadoBadgeHtml(estado) {
  return `<span class="badge ${ESTADO_TONO[estado]}">${ESTADO_LABEL[estado]}</span>`;
}

/* ---------------- Tab Stock ---------------- */

PANEL_TABS.push({ id: "stock", label: "Stock" });
PANEL_RENDERERS.stock = function renderStock(el) {
  const localId = ui.sesion.localId;
  const insumos = insumosDeLocal(localId)
    .slice()
    .sort((a, b) => {
      const orden = { sinStock: 0, critico: 1, bajo: 2, saludable: 3 };
      return orden[estadoStock(a)] - orden[estadoStock(b)];
    });
  const alertas = insumos.filter((i) => ["sinStock", "critico", "bajo"].includes(estadoStock(i)));

  el.innerHTML = `
    <div class="view-head">
      <div>
        <h2>Stock — ${localById(localId).nombre}</h2>
        <p class="sub">Insumos y bebidas de ejemplo. Se pueden editar o borrar.</p>
      </div>
      <button type="button" class="btn btn--primary" id="btnNuevoInsumo">+ Agregar insumo</button>
    </div>

    ${alertas.length ? `
      <div class="alertas-box">
        <h4>Sugerencias de reposición</h4>
        ${alertas.map((i) => `
          <div class="alerta-row">
            <span>${estadoBadgeHtml(estadoStock(i))} <b>${i.nombre}</b> — quedan ${calcularStockActual(i.id)} ${i.unidad}</span>
            <span class="mono">Reponer ${necesidadReposicion(i)} ${i.unidad}</span>
          </div>
        `).join("")}
      </div>
    ` : ""}

    <div class="table-wrap">
      <table>
        <thead><tr><th>Insumo</th><th>Categoría</th><th>Stock actual</th><th>Mín. / Objetivo</th><th>Estado</th><th></th></tr></thead>
        <tbody>
          ${insumos.map((i) => `
            <tr>
              <td>${i.nombre}</td>
              <td><span class="badge muted">${i.categoria === "cocina" ? "Cocina" : "Bebida"}</span></td>
              <td class="mono">${calcularStockActual(i.id)} ${i.unidad}</td>
              <td class="mono">${i.stockMinimo} / ${i.stockObjetivo}</td>
              <td>${estadoBadgeHtml(estadoStock(i))}</td>
              <td>
                <div class="row-actions">
                  <button type="button" class="link-btn" data-mov="${i.id}">Movimiento</button>
                  <button type="button" class="link-btn" data-edit="${i.id}">Editar</button>
                  <button type="button" class="link-btn link-btn--danger" data-del="${i.id}">Borrar</button>
                </div>
              </td>
            </tr>
          `).join("")}
        </tbody>
      </table>
    </div>
  `;

  el.querySelector("#btnNuevoInsumo").addEventListener("click", () => abrirModalInsumo(null, localId, el));
  el.querySelectorAll("[data-mov]").forEach((b) => b.addEventListener("click", () => abrirModalMovimiento(b.dataset.mov, el)));
  el.querySelectorAll("[data-edit]").forEach((b) => b.addEventListener("click", () => abrirModalInsumo(b.dataset.edit, localId, el)));
  el.querySelectorAll("[data-del]").forEach((b) => b.addEventListener("click", () => {
    const insumo = state.insumos.find((i) => i.id === b.dataset.del);
    if (!confirm(`¿Borrar "${insumo.nombre}"? También se borra su historial de movimientos.`)) return;
    state.insumos = state.insumos.filter((i) => i.id !== insumo.id);
    state.movimientos = state.movimientos.filter((m) => m.insumoId !== insumo.id);
    saveState();
    toast("Insumo borrado", "info");
    PANEL_RENDERERS.stock(el);
  }));
};

function abrirModalInsumo(insumoId, localId, panelEl) {
  const editando = insumoId ? state.insumos.find((i) => i.id === insumoId) : null;
  openModal(
    `<div class="form-modal">
      <h3>${editando ? "Editar insumo" : "Agregar insumo"}</h3>
      <div class="field"><label>Nombre</label><input type="text" id="fNombre" value="${editando ? editando.nombre : ""}" /></div>
      <div class="field"><label>Categoría</label>
        <select id="fCategoria">
          <option value="cocina" ${editando && editando.categoria === "cocina" ? "selected" : ""}>Cocina</option>
          <option value="bebida" ${editando && editando.categoria === "bebida" ? "selected" : ""}>Bebida</option>
        </select>
      </div>
      <div class="field"><label>Unidad</label><input type="text" id="fUnidad" placeholder="kg, litro, unidad..." value="${editando ? editando.unidad : ""}" /></div>
      <div class="field-row">
        <div class="field"><label>Stock mínimo</label><input type="number" min="0" id="fMinimo" value="${editando ? editando.stockMinimo : 0}" /></div>
        <div class="field"><label>Stock objetivo</label><input type="number" min="0" id="fObjetivo" value="${editando ? editando.stockObjetivo : 0}" /></div>
      </div>
      ${!editando ? `<div class="field"><label>Stock inicial</label><input type="number" min="0" id="fInicial" value="0" /></div>` : ""}
      <div class="modal-actions">
        <button type="button" class="btn btn--ghost" id="fCancel">Cancelar</button>
        <button type="button" class="btn btn--primary" id="fGuardar">Guardar</button>
      </div>
    </div>`,
    (box) => {
      box.querySelector("#fCancel").addEventListener("click", closeModal);
      box.querySelector("#fGuardar").addEventListener("click", () => {
        const nombre = box.querySelector("#fNombre").value.trim();
        if (!nombre) { toast("Ponele un nombre al insumo", "warn"); return; }
        const categoria = box.querySelector("#fCategoria").value;
        const unidad = box.querySelector("#fUnidad").value.trim() || "unidad";
        const stockMinimo = Number(box.querySelector("#fMinimo").value) || 0;
        const stockObjetivo = Number(box.querySelector("#fObjetivo").value) || 0;
        if (editando) {
          Object.assign(editando, { nombre, categoria, unidad, stockMinimo, stockObjetivo });
        } else {
          const nuevo = { id: uid("ins"), nombre, categoria, unidad, localId, stockMinimo, stockObjetivo, esEjemplo: false };
          state.insumos.push(nuevo);
          const inicial = Number(box.querySelector("#fInicial").value) || 0;
          if (inicial > 0) {
            state.movimientos.push({ id: uid("mov"), insumoId: nuevo.id, localId, tipo: "entrada", cantidad: inicial, fecha: new Date().toISOString(), nota: "Carga inicial", usuario: ui.sesion.nombre || ui.sesion.rol });
          }
        }
        saveState();
        closeModal();
        toast(editando ? "Insumo actualizado" : "Insumo agregado", "good");
        PANEL_RENDERERS.stock(panelEl);
      });
    }
  );
}

const MOVIMIENTO_INFO = {
  entrada: { hint: "Se suma al stock actual.", placeholder: "Ej: pedido a Distribuidora Beniardá" },
  salida: { hint: "Se resta del stock actual.", placeholder: "Ej: consumo del servicio de hoy" },
  merma: { hint: "Se resta del stock actual — quedó registrado por qué se perdió.", placeholder: "Ej: se rompió / venció / error de conteo" },
  ajuste: { hint: "Corrige el stock a mano (sumando o restando lo que falte).", placeholder: "Ej: corrección tras inventario físico" },
};

function abrirModalMovimiento(insumoId, panelEl) {
  const insumo = state.insumos.find((i) => i.id === insumoId);
  openModal(
    `<div class="form-modal">
      <h3>Movimiento — ${insumo.nombre}</h3>
      <p class="pin-hint">Stock actual: ${calcularStockActual(insumo.id)} ${insumo.unidad}</p>
      <div class="field"><label>Tipo</label>
        <select id="mTipo">
          <option value="entrada">Entrada (compra/recepción)</option>
          <option value="salida">Salida (consumo/venta)</option>
          <option value="merma">Merma (rotura, vencido, error)</option>
          <option value="ajuste">Ajuste manual</option>
        </select>
      </div>
      <p class="field-hint" id="mHint">${MOVIMIENTO_INFO.entrada.hint}</p>
      <div class="field"><label>Cantidad (${insumo.unidad})</label><input type="number" id="mCantidad" min="0" step="any" /></div>
      <div class="field"><label>Nota (opcional)</label><input type="text" id="mNota" placeholder="${MOVIMIENTO_INFO.entrada.placeholder}" /></div>
      <div class="modal-actions">
        <button type="button" class="btn btn--ghost" id="mCancel">Cancelar</button>
        <button type="button" class="btn btn--primary" id="mGuardar">Registrar</button>
      </div>
    </div>`,
    (box) => {
      box.querySelector("#mTipo").addEventListener("change", (e) => {
        const info = MOVIMIENTO_INFO[e.target.value];
        box.querySelector("#mHint").textContent = info.hint;
        box.querySelector("#mNota").placeholder = info.placeholder;
      });
      box.querySelector("#mCancel").addEventListener("click", closeModal);
      box.querySelector("#mGuardar").addEventListener("click", () => {
        const tipo = box.querySelector("#mTipo").value;
        const cantidadIngresada = Number(box.querySelector("#mCantidad").value);
        if (!cantidadIngresada || cantidadIngresada === 0) { toast("Ingresá una cantidad", "warn"); return; }
        const nota = box.querySelector("#mNota").value.trim();
        const cantidad = (tipo === "salida" || tipo === "merma") ? -Math.abs(cantidadIngresada) : cantidadIngresada;
        state.movimientos.push({
          id: uid("mov"), insumoId: insumo.id, localId: insumo.localId, tipo,
          cantidad, fecha: new Date().toISOString(), nota, usuario: ui.sesion.nombre || ui.sesion.rol,
        });
        saveState();
        closeModal();
        toast("Movimiento registrado", "good");
        PANEL_RENDERERS.stock(panelEl);
      });
    }
  );
}
