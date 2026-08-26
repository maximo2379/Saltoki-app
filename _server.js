const http = require("http");
const fs = require("fs");
const path = require("path");
const os = require("os");

const root = __dirname;
const port = process.env.PORT || 8423;
const CODIGO_VALIDEZ_MS = 45 * 1000;

const mime = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon",
};

/* ---------------------------------------------------------------
   Estado en memoria (se pierde al reiniciar el server — es una
   prueba de concepto, no una base de datos real).
------------------------------------------------------------------ */
const codigosPorLocal = {}; // localId -> { codigo, expiraEn }
const fichajesServer = []; // { id, localId, empleadoId, empleadoNombre, entrada, salida }
let ficharUid = 1;

function codigoDeLocal(localId) {
  const actual = codigosPorLocal[localId];
  if (actual && Date.now() < actual.expiraEn) return actual;
  const nuevo = {
    codigo: Math.random().toString(36).slice(2, 8).toUpperCase(),
    expiraEn: Date.now() + CODIGO_VALIDEZ_MS,
  };
  codigosPorLocal[localId] = nuevo;
  return nuevo;
}

function lanIp() {
  const ifaces = os.networkInterfaces();
  for (const nombre of Object.keys(ifaces)) {
    for (const iface of ifaces[nombre]) {
      if (iface.family === "IPv4" && !iface.internal) return iface.address;
    }
  }
  return "127.0.0.1";
}

function enviarJson(res, status, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Access-Control-Allow-Origin": "*",
  });
  res.end(body);
}

function leerBody(req, cb) {
  let data = "";
  req.on("data", (chunk) => (data += chunk));
  req.on("end", () => {
    try {
      cb(null, data ? JSON.parse(data) : {});
    } catch (e) {
      cb(e);
    }
  });
}

function manejarApi(req, res, urlPath, query) {
  if (req.method === "GET" && urlPath === "/api/lan-ip") {
    return enviarJson(res, 200, { ip: lanIp(), port });
  }

  if (req.method === "GET" && urlPath.startsWith("/api/codigo/")) {
    const localId = urlPath.split("/")[3];
    const c = codigoDeLocal(localId);
    return enviarJson(res, 200, { localId, codigo: c.codigo, expiraEn: c.expiraEn });
  }

  if (req.method === "GET" && urlPath === "/api/verificar-codigo") {
    const c = codigosPorLocal[query.get("local")];
    const valido = !!c && c.codigo === query.get("codigo") && Date.now() < c.expiraEn;
    return enviarJson(res, 200, { valido });
  }

  if (req.method === "GET" && urlPath.startsWith("/api/fichajes/")) {
    const localId = urlPath.split("/")[3];
    const hoy = new Date().toDateString();
    const lista = fichajesServer
      .filter((f) => f.localId === localId && new Date(f.entrada).toDateString() === hoy)
      .sort((a, b) => new Date(b.entrada) - new Date(a.entrada));
    return enviarJson(res, 200, { fichajes: lista });
  }

  // Con código: lo usa fichar.html (celular del empleado, escaneó el QR de la pantalla).
  if (req.method === "POST" && urlPath === "/api/fichar") {
    return leerBody(req, (err, body) => {
      if (err) return enviarJson(res, 400, { ok: false, error: "body_invalido" });
      const { localId, codigo, empleadoId, empleadoNombre } = body;
      const c = codigosPorLocal[localId];
      if (!c || c.codigo !== codigo || Date.now() >= c.expiraEn) {
        return enviarJson(res, 200, { ok: false, error: "codigo_invalido" });
      }
      return enviarJson(res, 200, toggleFichajeServer(localId, empleadoId, empleadoNombre));
    });
  }

  // Sin código: lo usa la grilla de la tablet del local (ya es un dispositivo de confianza en el local).
  if (req.method === "POST" && urlPath === "/api/fichar-directo") {
    return leerBody(req, (err, body) => {
      if (err) return enviarJson(res, 400, { ok: false, error: "body_invalido" });
      const { localId, empleadoId, empleadoNombre } = body;
      return enviarJson(res, 200, toggleFichajeServer(localId, empleadoId, empleadoNombre));
    });
  }

  enviarJson(res, 404, { error: "not_found" });
}

function toggleFichajeServer(localId, empleadoId, empleadoNombre) {
  const abierto = fichajesServer.find((f) => f.empleadoId === empleadoId && !f.salida);
  const ahora = new Date().toISOString();
  if (abierto) {
    abierto.salida = ahora;
    return { ok: true, tipo: "salida", hora: ahora, empleadoNombre };
  }
  fichajesServer.push({
    id: "sf_" + ficharUid++,
    localId,
    empleadoId,
    empleadoNombre,
    entrada: ahora,
    salida: null,
  });
  return { ok: true, tipo: "entrada", hora: ahora, empleadoNombre };
}

http
  .createServer((req, res) => {
    const full = new URL(req.url, "http://internal");
    const urlPath = decodeURIComponent(full.pathname);

    if (req.method === "OPTIONS") {
      res.writeHead(204, {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type",
      });
      return res.end();
    }

    if (urlPath.startsWith("/api/")) {
      return manejarApi(req, res, urlPath, full.searchParams);
    }

    let staticPath = urlPath === "/" ? "/index.html" : urlPath;
    const filePath = path.join(root, staticPath);
    if (!filePath.startsWith(root)) {
      res.writeHead(403);
      return res.end("Forbidden");
    }
    fs.readFile(filePath, (err, data) => {
      if (err) {
        res.writeHead(404);
        return res.end("Not found: " + urlPath);
      }
      const ext = path.extname(filePath);
      res.writeHead(200, { "Content-Type": mime[ext] || "application/octet-stream" });
      res.end(data);
    });
  })
  .listen(port, () => {
    console.log("Saltoki OS listening on " + port + " (LAN: " + lanIp() + ":" + port + "), root=" + root);
  });
