import { test } from "node:test";
import assert from "node:assert/strict";
import {
  REGLAS_DEFECTO, calcularFilasLiquidacion, cargarEstado, comisionDomicilio,
  comisionMostrador, crearSemilla, ejecutarComando, filasLiquidacion,
  migrarV1aV2, persistir, resumenQuincena, validarSnapshot,
} from "../src/domain/dominio.js";
import { accionCerrarQuincena, accionRegistrarVenta } from "../src/domain/acciones.js";

const lunes = "2026-12-14T11:00:00"; // lunes diurno
const domingo = "2026-12-13T11:30:00"; // domingo

function storageFalso(inicial = {}) {
  const datos = { ...inicial };
  return {
    datos,
    getItem: (k) => (k in datos ? datos[k] : null),
    setItem: (k, v) => { datos[k] = String(v); },
  };
}

test("fixture: manoObra 1000, materiales 500, 20% sobre mano de obra = 200 (no 300)", () => {
  const reglas20 = { ...REGLAS_DEFECTO, domicilioPct: 20 };
  const r = comisionDomicilio(1000, lunes, "Diurna", reglas20);
  assert.equal(r.monto, 200);
  assert.equal(r.pct, 20);
});

test("caso resuelto: domingo, mano de obra 30000 + cerradura 38000 = 68000, comisión 9000", () => {
  const r = comisionDomicilio(30000, domingo, "Diurna", REGLAS_DEFECTO);
  assert.equal(r.pct, 30);
  assert.equal(r.monto, 9000);
  assert.equal(30000 + 38000, 68000);
});

test("recargo nocturno +5 pts solo en nocturna/domingo", () => {
  assert.equal(comisionDomicilio(30000, "2026-12-14T22:00:00", "Nocturna", REGLAS_DEFECTO).pct, 30);
  assert.equal(comisionDomicilio(30000, lunes, "Diurna", REGLAS_DEFECTO).pct, 25);
  assert.equal(comisionDomicilio(30000, "2026-12-14T03:00:00", "Diurna", REGLAS_DEFECTO).pct, 30);
});

test("comisiones por línea: copias fijas, cerraduras 6% tras descuento, insumos 2%", () => {
  const items = [
    { linea: "copias", precio: 3500, cantidad: 2, fijaKey: "copiaComun" },
    { linea: "copias", precio: 45000, cantidad: 1, fijaKey: "copiaCodificada" },
    { linea: "cerraduras", precio: 38000, cantidad: 1, fijaKey: null },
    { linea: "insumos", precio: 40000, cantidad: 1, fijaKey: null },
  ];
  // 2*500 + 5000 + 38000*0.9*0.06=2052 + 40000*0.9*0.02=720
  assert.equal(comisionMostrador(items, 10, REGLAS_DEFECTO), 8772);
});

test("semilla: 6 quincenas, ~400 registros, devoluciones, anticipos, comandos, caso resuelto", () => {
  const s = crearSemilla();
  const e = s.entidades;
  assert.equal(e.quincenas.length, 6);
  assert.ok(e.operaciones.length + e.ordenes.length >= 400,
    "registros: " + (e.operaciones.length + e.ordenes.length));
  assert.equal(e.devoluciones.length, 8);
  const cerradas = new Set(e.quincenas.filter((q) => q.estado === "Cerrada").map((q) => q.id));
  assert.equal(e.devoluciones.filter((d) => cerradas.has(d.quincenaOperacion)).length, 2);
  assert.equal(e.anticipos.length, 3);
  assert.equal(e.operaciones.filter((o) => o.estado === "En revisión").length, 1);
  assert.equal(e.comandos.length, 6);
  assert.equal(e.comandos.filter((c) => c.estado === "Aplicado").length, 5);
  assert.equal(e.comandos.filter((c) => c.estado === "Rechazado").length, 1);
  assert.ok(e.propuestas.some((p) => p.decision === "Pendiente"));
  assert.ok(e.propuestas.some((p) => p.decision === "Rechazada"));
  assert.equal(e.cierres.length, 1);
  assert.equal(e.ajustes.length, 1);
  const caso = e.ordenes.find((o) => o.total === 68000 && o.manoObra === 30000 && o.materiales === 38000 && o.comision === 9000);
  assert.ok(caso, "caso resuelto Técnico A $68.000/$9.000 presente en la semilla");
  assert.equal(validarSnapshot(s), null);
});

test("conciliación panel vs liquidaciones en las 6 quincenas: diferencia 0", () => {
  const s = crearSemilla();
  for (const q of s.entidades.quincenas) {
    const r = resumenQuincena(s, q.id);
    const filas = filasLiquidacion(s, q.id);
    const comLiq = filas.reduce((sum, f) => sum + f.comisionMostrador + f.comisionDomicilio, 0);
    assert.equal(r.comisiones - comLiq, 0, "quincena " + q.id);
    for (const f of filas) assert.ok(f.neto >= 0, "neto nunca negativo");
  }
});

test("idempotencia: mismo id+datos un solo efecto; datos distintos rechazo sin escritura", () => {
  const storage = storageFalso();
  let s = crearSemilla();
  const qid = s.entidades.quincenas.at(-1).id;
  const datos = {
    linea: "copias",
    items: [{ catalogoId: "copia-comun", nombre: "Copia de llave común", linea: "copias", precio: 3500, cantidad: 1, fijaKey: "copiaComun" }],
    descuentoPct: 0, total: 3500, personaId: "per-vendedor-a",
    fechaHora: new Date().toISOString(),
  };
  const comando = { id: "cmd-test-1", tipo: "RegistrarVenta", entidad: "Operación", actorId: "per-vendedor-a", revisionEsperada: s.revision, datos };
  const antes = s.entidades.operaciones.length;
  const r1 = ejecutarComando(s, comando, accionRegistrarVenta(comando, { ...datos, fechaISO: datos.fechaHora }), { storage });
  assert.equal(r1.ok, true);
  s = r1.nuevoEstado;
  assert.equal(s.entidades.operaciones.length, antes + 1);
  const r2 = ejecutarComando(s, comando, accionRegistrarVenta(comando, { ...datos, fechaISO: datos.fechaHora }), { storage });
  assert.equal(r2.ok, true);
  assert.equal(r2.repetido, true);
  assert.equal(r2.resultado, r1.resultado);
  assert.equal(r2.nuevoEstado.entidades.operaciones.length, antes + 1);
  const distinto = { ...comando, datos: { ...datos, total: 9999 } };
  const r3 = ejecutarComando(s, distinto, () => "no debería aplicar", { storage });
  assert.equal(r3.ok, false);
  assert.equal(s.entidades.operaciones.length, antes + 1);
  assert.ok(qid);
});

test("revisión desactualizada: conflicto sin escritura", () => {
  const s = crearSemilla();
  const comando = { id: "cmd-test-rev", tipo: "X", entidad: "Reglas", actorId: "per-encargado", revisionEsperada: s.revision - 1, datos: {} };
  const r = ejecutarComando(s, comando, () => "no", { storage: storageFalso() });
  assert.equal(r.ok, false);
  assert.equal(r.conflictoRevision, true);
});

test("fallo de guardado conserva estado y borrador con el mismo id; reintento aplica una vez", () => {
  const storage = storageFalso();
  const s = crearSemilla();
  const comando = { id: "cmd-test-fallo", tipo: "X", entidad: "Reglas", actorId: "per-encargado", revisionEsperada: s.revision, datos: { a: 1 } };
  const aplicar = (estado) => { estado.entidades.reglas.cerradurasPct = 7; return "ok"; };
  const r1 = ejecutarComando(s, comando, aplicar, { storage, simularFallo: true });
  assert.equal(r1.ok, false);
  assert.equal(r1.falloGuardado, true);
  assert.equal(r1.borrador.comando.id, "cmd-test-fallo");
  assert.equal(s.entidades.reglas.cerradurasPct, 6);
  const r2 = ejecutarComando(s, r1.borrador.comando, r1.borrador.aplicar, { storage });
  assert.equal(r2.ok, true);
  assert.equal(r2.nuevoEstado.entidades.reglas.cerradurasPct, 7);
  assert.equal(r2.nuevoEstado.comandosAplicados.filter((c) => c.id === "cmd-test-fallo").length, 1);
});

test("migración v1→v2 preserva ids y cantidades; copia inválida rechazada", () => {
  const v1 = {
    schemaVersion: 1,
    entidades: {
      personas: [{ id: "per-fix", nombre: "Técnico A", rol: "tecnico", fechaIngreso: "2024-01-01" }],
      operaciones: [{ id: "op-v1", total: 3500, personaId: "per-fix", estado: "Registrada", quincenaId: "2026-12-1", fechaHora: lunes, comision: 500 }],
      ordenes: [],
      quincenas: [{ id: "2026-12-1", etiqueta: "1–15 dic 2026", estado: "Abierta", cerradaEn: null }],
      liquidaciones: [],
    },
  };
  assert.equal(validarSnapshot(v1), null);
  const migrado = migrarV1aV2(JSON.parse(JSON.stringify(v1)));
  assert.equal(migrado.schemaVersion, 2);
  assert.equal(migrado.revision, 1);
  assert.deepEqual(migrado.eventos, []);
  assert.deepEqual(migrado.comandosAplicados, []);
  assert.equal(migrado.entidades.operaciones[0].id, "op-v1");
  assert.equal(migrado.entidades.operaciones[0].total, 3500);
  const invalida = JSON.parse(JSON.stringify(migrado));
  invalida.entidades.operaciones[0].personaId = "per-inexistente";
  assert.ok(validarSnapshot(invalida));
  const dup = JSON.parse(JSON.stringify(migrado));
  dup.entidades.operaciones.push({ ...dup.entidades.operaciones[0] });
  assert.ok(validarSnapshot(dup));
});

test("anticipo mayor que la comisión: neto 0 y saldo 6000 a la siguiente; cierre repetido mantiene 200", () => {
  const reglas20 = { ...REGLAS_DEFECTO, domicilioPct: 20 };
  const fixture = () => ({
    schemaVersion: 2, revision: 1, eventos: [], comandosAplicados: [],
    entidades: {
      personas: [{ id: "per-fix", nombre: "Técnico A", rol: "tecnico", fechaIngreso: "2024-01-01", archivada: false }],
      operaciones: [],
      ordenes: [{ id: "ord-fix", nroCorrelativo: 1, fechaHora: lunes, tipo: "Apertura de puerta", barrio: "Centro", franja: "Diurna", manoObra: 1000, materiales: 500, total: 1500, personaId: "per-fix", estado: "Registrada", quincenaId: "2026-12-1", comision: 200, comisionNeta: 200, pctAplicado: 20, recargo: false, archivada: false }],
      quincenas: [{ id: "2026-12-1", etiqueta: "1–15 dic 2026", estado: "Abierta", cerradaEn: null }],
      liquidaciones: [], devoluciones: [], anticipos: [], ajustes: [], descuentos: [],
      cierres: [], comandos: [], propuestas: [], reglas: reglas20, catalogo: [], proximoNro: 2,
    },
  });
  const ea = fixture();
  ea.entidades.ordenes[0].comisionNeta = 14000;
  ea.entidades.anticipos.push({ id: "ant-fix", personaId: "per-fix", monto: 20000, fecha: lunes, quincenaId: "2026-12-1", estado: "Pendiente", aplicadoEnLiquidacion: null });
  const filaAnt = calcularFilasLiquidacion(ea, "2026-12-1", {})[0];
  assert.equal(filaAnt.neto, 0);
  assert.equal(filaAnt.saldoArrastrado, 6000);

  const storage = storageFalso();
  let ef = fixture();
  const cmd1 = { id: "cmd-cierre-1", tipo: "CerrarQuincena", entidad: "Quincena", actorId: "per-fix", revisionEsperada: ef.revision, datos: { quincenaId: "2026-12-1" } };
  const r1 = ejecutarComando(ef, cmd1, accionCerrarQuincena(cmd1, "2026-12-1", "per-fix"), { storage });
  assert.equal(r1.ok, true);
  ef = r1.nuevoEstado;
  assert.equal(filasLiquidacion(ef, "2026-12-1")[0].neto, 200);
  const cmd2 = { id: "cmd-cierre-2", tipo: "CerrarQuincena", entidad: "Quincena", actorId: "per-fix", revisionEsperada: ef.revision, datos: { quincenaId: "2026-12-1" } };
  const r2 = ejecutarComando(ef, cmd2, accionCerrarQuincena(cmd2, "2026-12-1", "per-fix"), { storage });
  assert.equal(r2.ok, true);
  assert.match(r2.resultado, /ya está cerrada/);
  assert.equal(filasLiquidacion(r2.nuevoEstado, "2026-12-1")[0].comisionDomicilio, 200);
  assert.equal(filasLiquidacion(r2.nuevoEstado, "2026-12-1")[0].neto, 200);
});

test("persistencia: semilla solo al primer arranque y datos persisten al recargar", () => {
  const storage = storageFalso();
  const primera = cargarEstado(storage);
  assert.equal(primera.errorCarga, null);
  const crudo1 = storage.datos["llaves-cordoba-v2"];
  assert.ok(crudo1);
  const segunda = cargarEstado(storage);
  assert.equal(segunda.estado.revision, primera.estado.revision);
  assert.equal(segunda.estado.entidades.operaciones.length, primera.estado.entidades.operaciones.length);
  persistir(segunda.estado, { storage });
  assert.equal(JSON.parse(storage.datos["llaves-cordoba-v2"]).schemaVersion, 2);
  const corrupta = cargarEstado(storageFalso({ "llaves-cordoba-v2": "{truncado" }));
  assert.ok(corrupta.errorCarga);
  assert.ok(corrupta.copiaCruda);
});
