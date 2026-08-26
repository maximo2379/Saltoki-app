/* ---------------------------------------------------------------
   Saltoki OS — datos de ejemplo (demo v0, sin backend).
   TODO lo de este archivo es de ejemplo — se puede editar/borrar
   desde la app una vez que el cliente confirme los datos reales.
------------------------------------------------------------------ */

let _uidCounter = 1;
function uid(prefix) {
  return prefix + "_" + _uidCounter++;
}

const LOCALES = [
  { id: "plaza", nombre: "Saltoki Plaza", color: "#5be08a" },
  { id: "cafe", nombre: "Saltoki Café", color: "#f5b23f" },
  { id: "experience", nombre: "Saltoki Experience", color: "#c77dff" },
  { id: "molino", nombre: "Molino Benidorm", color: "#ff5d8f" },
];

function localById(id) {
  return LOCALES.find((l) => l.id === id) || null;
}

/* ---------------- Empleados ---------------- */

const NOMBRES = [
  "Mateo", "Lucía", "Hugo", "Martina", "Bruno", "Valentina", "Diego", "Sofía",
  "Pablo", "Carla", "Iker", "Noa", "Marc", "Aitana", "Adrián", "Julia",
  "Álvaro", "Paula", "Nico", "Emma", "Rubén", "Vera", "Marcos", "Irene",
  "Dani", "Clara", "Sergio", "Marta", "Álex", "Nerea",
];
const APELLIDOS = [
  "García", "Martínez", "López", "Sánchez", "Romero", "Torres", "Navarro",
  "Ramos", "Gil", "Serrano", "Molina", "Ortega", "Delgado", "Castro",
  "Vidal", "Ferrer", "Prats", "Bosch", "Roig", "Camps",
];

let _nameCursor = 0;
function nextNombreCompleto() {
  const nombre = NOMBRES[_nameCursor % NOMBRES.length];
  // stride primo entre sí con APELLIDOS.length para que los apellidos no se repitan
  // dentro de un mismo local (14 personas seguidas) antes de dar toda la vuelta.
  const apellido = APELLIDOS[(_nameCursor * 7) % APELLIDOS.length];
  _nameCursor++;
  return nombre + " " + apellido;
}

/** Plantilla pedida por el cliente (a confirmar): 5 cocina, 7 sala, 1 gerente, 1 limpieza — POR LOCAL. */
function buildEmpleadosSeed() {
  _nameCursor = 0;
  const empleados = [];
  LOCALES.forEach((local) => {
    const puestos = [
      "Gerente",
      ...Array(5).fill("Cocina"),
      ...Array(7).fill("Sala"),
      "Limpieza",
    ];
    puestos.forEach((puesto) => {
      empleados.push({
        id: uid("emp"),
        nombre: nextNombreCompleto(),
        puesto,
        rol: puesto === "Gerente" ? "gerente" : "empleado",
        localId: local.id,
        estado: "Activo",
      });
    });
  });
  return empleados;
}

/* ---------------- Insumos + movimientos de stock ---------------- */

/** Catálogo de ejemplo — pensado para poder borrarse/editarse fácil desde Stock. */
const INSUMOS_TEMPLATE = [
  { nombre: "Carne de ternera", categoria: "cocina", unidad: "kg", stockMinimo: 8, stockObjetivo: 25 },
  { nombre: "Pollo", categoria: "cocina", unidad: "kg", stockMinimo: 10, stockObjetivo: 30 },
  { nombre: "Pescado fresco", categoria: "cocina", unidad: "kg", stockMinimo: 5, stockObjetivo: 15 },
  { nombre: "Patatas", categoria: "cocina", unidad: "kg", stockMinimo: 20, stockObjetivo: 60 },
  { nombre: "Tomate", categoria: "cocina", unidad: "kg", stockMinimo: 10, stockObjetivo: 25 },
  { nombre: "Queso", categoria: "cocina", unidad: "kg", stockMinimo: 6, stockObjetivo: 18 },
  { nombre: "Pan", categoria: "cocina", unidad: "unidad", stockMinimo: 30, stockObjetivo: 100 },
  { nombre: "Aceite de oliva", categoria: "cocina", unidad: "litro", stockMinimo: 5, stockObjetivo: 15 },
  { nombre: "Cerveza de barril", categoria: "bebida", unidad: "litro", stockMinimo: 20, stockObjetivo: 60 },
  { nombre: "Vino tinto", categoria: "bebida", unidad: "botella", stockMinimo: 12, stockObjetivo: 36 },
  { nombre: "Refrescos", categoria: "bebida", unidad: "unidad", stockMinimo: 40, stockObjetivo: 120 },
  { nombre: "Ginebra", categoria: "bebida", unidad: "botella", stockMinimo: 4, stockObjetivo: 12 },
  { nombre: "Ron", categoria: "bebida", unidad: "botella", stockMinimo: 4, stockObjetivo: 12 },
];

/**
 * Nivel de stock inicial a propósito DISTINTO por local (fracción del stock objetivo),
 * pensado para que se note al cambiar de local en la demo — y con algo de sentido narrativo
 * por tipo de local (Café necesita pollo/cerveza, Experience carne/ginebra para cócteles, etc).
 * Lo que no se lista acá queda "saludable" (NIVEL_DEFAULT).
 */
const NIVELES_POR_LOCAL = {
  plaza: { "Patatas": 0.25, "Refrescos": 0.25, "Queso": 0.4, "Ron": 0.42 },
  cafe: { "Pollo": 0.2, "Cerveza de barril": 0.28, "Pan": 0.45 },
  experience: { "Carne de ternera": 0.2, "Ginebra": 0.25, "Vino tinto": 0.4 },
  molino: { "Vino tinto": 0.22, "Refrescos": 0.3, "Aceite de oliva": 0.42 },
};
const NIVEL_DEFAULT = 0.85;

function buildInsumosYMovimientosSeed() {
  const insumos = [];
  const movimientos = [];
  LOCALES.forEach((local) => {
    INSUMOS_TEMPLATE.forEach((tpl) => {
      const insumo = {
        id: uid("ins"),
        nombre: tpl.nombre,
        categoria: tpl.categoria,
        unidad: tpl.unidad,
        localId: local.id,
        stockMinimo: tpl.stockMinimo,
        stockObjetivo: tpl.stockObjetivo,
        esEjemplo: true,
      };
      insumos.push(insumo);
      const overrides = NIVELES_POR_LOCAL[local.id] || {};
      const nivel = overrides[tpl.nombre] != null ? overrides[tpl.nombre] : NIVEL_DEFAULT;
      const cantidadInicial = Math.max(0, Math.round(tpl.stockObjetivo * nivel));
      movimientos.push({
        id: uid("mov"),
        insumoId: insumo.id,
        localId: local.id,
        tipo: "entrada",
        cantidad: cantidadInicial,
        fecha: isoHaceDias(6),
        nota: "Carga inicial (ejemplo)",
        usuario: "Sistema",
      });
    });
  });
  return { insumos, movimientos };
}

function isoHaceDias(dias) {
  const d = new Date();
  d.setDate(d.getDate() - dias);
  return d.toISOString();
}

/* ---------------- Proveedores ---------------- */

function buildProveedoresSeed() {
  return [
    {
      id: uid("prov"),
      nombre: "Distribuidora Beniardá",
      telefono: "+34 611 22 33 44",
      insumoHabitual: "Carnes y pollo",
      compras: [
        { fecha: isoHaceDias(4), insumo: "Carne de ternera", cantidad: 15, unidad: "kg", precio: 195 },
        { fecha: isoHaceDias(11), insumo: "Pollo", cantidad: 20, unidad: "kg", precio: 98 },
      ],
    },
    {
      id: uid("prov"),
      nombre: "Pescados Levante",
      telefono: "+34 622 33 44 55",
      insumoHabitual: "Pescado fresco",
      compras: [
        { fecha: isoHaceDias(2), insumo: "Pescado fresco", cantidad: 8, unidad: "kg", precio: 112 },
      ],
    },
    {
      id: uid("prov"),
      nombre: "Verdulería El Puerto",
      telefono: "+34 633 44 55 66",
      insumoHabitual: "Verduras y patatas",
      compras: [
        { fecha: isoHaceDias(3), insumo: "Patatas", cantidad: 40, unidad: "kg", precio: 36 },
        { fecha: isoHaceDias(3), insumo: "Tomate", cantidad: 15, unidad: "kg", precio: 27 },
      ],
    },
    {
      id: uid("prov"),
      nombre: "Bebidas Costa Blanca",
      telefono: "+34 644 55 66 77",
      insumoHabitual: "Cerveza, vino y refrescos",
      compras: [
        { fecha: isoHaceDias(7), insumo: "Cerveza de barril", cantidad: 50, unidad: "litro", precio: 145 },
        { fecha: isoHaceDias(7), insumo: "Refrescos", cantidad: 96, unidad: "unidad", precio: 62 },
      ],
    },
    {
      id: uid("prov"),
      nombre: "Licores Benidorm",
      telefono: "+34 655 66 77 88",
      insumoHabitual: "Ginebra, ron y licores",
      compras: [
        { fecha: isoHaceDias(15), insumo: "Ginebra", cantidad: 6, unidad: "botella", precio: 84 },
        { fecha: isoHaceDias(15), insumo: "Ron", cantidad: 6, unidad: "botella", precio: 78 },
      ],
    },
  ];
}
