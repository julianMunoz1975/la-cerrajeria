import { useState } from "react";
import {
  LINEAS, LS_KEY, aInputLocal, correrPruebasDominio, crearSemilla,
  fmt$, fmtFecha, fmtFechaHora, fmtPct, migrarV1aV2, nombrePersona,
  normalizarEstado, persistir, quincenaActualId, resumenQuincena, uid,
  validarSnapshot,
} from "../domain/dominio.js";
import { accionAgregarPersona, accionArchivarPersona } from "../domain/acciones.js";
import { Kpi, Pill, SelectorQuincena, Vacio, descargar } from "../components/ui.jsx";

export function VistaMetricas({ ctx }) {
  const { estado } = ctx;
  const [qid, setQid] = useState(() => quincenaActualId());
  const r = resumenQuincena(estado, qid);
  const ranking = estado.entidades.personas
    .filter((p) => p.rol !== "encargado")
    .map((p) => {
      let com = 0, cant = 0;
      estado.entidades.operaciones.concat(estado.entidades.ordenes).forEach((o) => {
        if (o.personaId === p.id && o.quincenaId === qid &&
          (o.estado === "Registrada" || o.estado === "Liquidada")) {
          com += o.comisionNeta; cant++;
        }
      });
      return { persona: p, comision: com, cantidad: cant };
    })
    .sort((a, b) => b.comision - a.comision);
  const ultimas = estado.entidades.quincenas.slice(-6);
  const datos = ultimas.map((q) => {
    const rr = resumenQuincena(estado, q.id);
    return { q, facturacion: rr.facturacion, comisiones: rr.comisiones };
  });
  const max = Math.max(...datos.map((d) => d.facturacion), 1);
  const W = 720, H = 300, base = 248, anchoBarra = 64;
  const espacio = W / Math.max(1, datos.length);

  return (
    <>
      <h2 className="titulo">Métricas</h2>
      <p className="bajada">
        Indicadores de la quincena elegida. Cuando no hay datos, se muestra «Sin datos»
        en lugar de 0% o promedio $0.
      </p>
      <div className="barra-filtros">
        <div className="campo">
          <label htmlFor="met-quincena">Quincena</label>
          <SelectorQuincena id="met-quincena" estado={estado} valor={qid} onChange={setQid} />
        </div>
      </div>
      <div className="kpis">
        <Kpi etiqueta="Ticket promedio mostrador"
          valor={r.ticketMostrador == null ? "Sin datos" : fmt$(r.ticketMostrador)}
          pie={r.cantOperaciones + " ventas válidas"} />
        <Kpi etiqueta="Ticket promedio domicilio" clase="kpi-metal"
          valor={r.ticketDomicilio == null ? "Sin datos" : fmt$(r.ticketDomicilio)}
          pie={r.totalOrdenes + " órdenes"} />
        <Kpi etiqueta="Órdenes nocturnas / domingo" clase="kpi-rojo"
          valor={r.totalOrdenes ? String(r.nocturnas) : "Sin datos"}
          pie={r.totalOrdenes ? fmtPct(r.nocturnas / r.totalOrdenes * 100) + " de los domicilios" : "Sin órdenes"} />
        <Kpi etiqueta="Comisión / facturación" clase="kpi-verde"
          valor={r.facturacion ? fmtPct(r.comisiones / r.facturacion * 100) : "Sin datos"}
          pie={fmt$(r.comisiones) + " sobre " + fmt$(r.facturacion)} />
      </div>
      <section className="card">
        <h3>Facturación y comisión por línea</h3>
        <div className="planilla">
          {Object.keys(LINEAS).map((l) => {
            const d = r.porLinea[l];
            return (
              <div className="fila" key={l}>
                <div>
                  <span className="nombre">{LINEAS[l]}</span>
                  <div className="detalle">
                    {d.cantidad} operaciones · comisión {fmt$(d.comision)} · comisión/facturación{" "}
                    {d.facturacion ? fmtPct(d.comision / d.facturacion * 100) : "Sin datos"}
                  </div>
                </div>
                <div className="monto monto-grande">{fmt$(d.facturacion)}</div>
              </div>
            );
          })}
        </div>
      </section>
      <section className="card">
        <h3>Ranking de comisiones</h3>
        {!ranking.some((x) => x.cantidad > 0) ? (
          <Vacio titulo="Sin datos">No hay operaciones en esta quincena.</Vacio>
        ) : (
          ranking.map((x, i) => (
            <div className="fila-rank" key={x.persona.id}>
              <span className="rank-num">{i + 1}</span>
              <div className="flex-1">
                <span className="font-bold">{x.persona.nombre}</span>
                <div className="text-[#5A6167] text-[.9rem]">
                  {x.persona.rol === "vendedor" ? "Mostrador" : "Domicilio"} · {x.cantidad} operaciones
                </div>
              </div>
              <div className="monto monto-grande">{fmt$(x.comision)}</div>
            </div>
          ))
        )}
      </section>
      <section className="card">
        <h3>Últimas 6 quincenas</h3>
        <p className="bajada mb-2">
          Barra oscura: facturación. Tramo dorado: comisiones devengadas.
        </p>
        {datos.some((d) => d.facturacion > 0) ? (
          <svg className="chart" viewBox={`0 0 ${W} ${H}`} role="img"
            aria-label="Gráfico de facturación y comisiones de las últimas 6 quincenas">
            <line x1="8" y1={base} x2={W - 8} y2={base} stroke="#DDD6C6" strokeWidth="2" />
            {datos.map((d, i) => {
              const h = Math.round(d.facturacion / max * 190);
              const hc = Math.round(d.comisiones / max * 190);
              const x = Math.round(i * espacio + (espacio - anchoBarra) / 2);
              return (
                <g key={d.q.id}>
                  <rect x={x} y={base - h} width={anchoBarra} height={h} rx="6" fill="#2E3338" />
                  <rect x={x} y={base - hc} width={anchoBarra} height={hc} rx="6" fill="#C9A227" />
                  <text x={x + anchoBarra / 2} y={base - h - 9} textAnchor="middle"
                    fontSize="15" fontWeight="700" fill="#2E3338">
                    {fmt$(d.facturacion)}
                  </text>
                  <text x={x + anchoBarra / 2} y={base + 24} textAnchor="middle"
                    fontSize="14" fill="#5A6167">
                    {d.q.etiqueta.replace(/ \d{4}$/, "")}
                  </text>
                  <text x={x + anchoBarra / 2} y={base + 44} textAnchor="middle"
                    fontSize="13" fill="#9A7B14">
                    com. {fmt$(d.comisiones)}
                  </text>
                </g>
              );
            })}
          </svg>
        ) : (
          <Vacio titulo="Sin datos">Todavía no hay facturación para graficar.</Vacio>
        )}
      </section>
    </>
  );
}

const ROL_NOMBRE = {
  vendedor: "Vendedor de mostrador",
  tecnico: "Técnico a domicilio",
  encargado: "Encargado",
};

export function VistaEquipo({ ctx }) {
  const { estado, personaId } = ctx;
  const [nombre, setNombre] = useState("");
  const [rol, setRol] = useState("vendedor");
  const [ingreso, setIngreso] = useState(() => aInputLocal(new Date()).slice(0, 10));

  function agregar() {
    if (!nombre.trim()) { ctx.mostrarMensaje("error", "Escribí el nombre de la persona."); return; }
    if (!ingreso) { ctx.mostrarMensaje("error", "Completá la fecha de ingreso."); return; }
    const datos = { nombre: nombre.trim(), rol, fechaIngreso: ingreso };
    const comando = {
      id: uid("cmd-persona"), tipo: "AgregarPersona", entidad: "Persona",
      actorId: personaId, revisionEsperada: estado.revision, datos,
    };
    const r = ctx.ejecutar(comando, accionAgregarPersona(comando, datos));
    if (r.ok) setNombre("");
  }
  function archivar(per) {
    const comando = {
      id: uid("cmd-arch-per"), tipo: "ArchivarPersona", entidad: "Persona",
      actorId: personaId, revisionEsperada: estado.revision, datos: { id: per.id },
    };
    ctx.ejecutar(comando, accionArchivarPersona(comando, per.id));
  }

  return (
    <>
      <h2 className="titulo">Equipo</h2>
      <p className="bajada">
        Ficha de cada persona: nombre de ejemplo, rol y fecha de ingreso. Archivar oculta
        a la persona de los selectores sin borrar su historial ni sus liquidaciones.
      </p>
      <section className="card">
        <h3>Personas ({estado.entidades.personas.length})</h3>
        {estado.entidades.personas.length === 0 ? (
          <Vacio titulo="Sin personas">Todavía no hay fichas cargadas.</Vacio>
        ) : (
          <div className="planilla">
            {estado.entidades.personas.map((per) => {
              const cant = estado.entidades.operaciones.concat(estado.entidades.ordenes)
                .filter((o) => o.personaId === per.id).length;
              return (
                <div className="fila" key={per.id}>
                  <div>
                    <span className="nombre">{per.nombre}</span>{" "}
                    {per.archivada && <Pill estado="Archivada" />}
                    <div className="detalle">
                      {ROL_NOMBRE[per.rol]} · ingreso {fmtFecha(per.fechaIngreso)} ·{" "}
                      {cant} operaciones en el historial
                    </div>
                    {per.rol !== "encargado" && (
                      <div className="fila-btns mt-[7px]">
                        <button type="button" className="btn btn-suave btn-chico"
                          onClick={() => archivar(per)}>
                          {per.archivada ? "Desarchivar" : "Archivar"}
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
      <section className="card">
        <h3>Agregar persona</h3>
        <div className="grid3">
          <div className="campo">
            <label htmlFor="equipo-nombre">Nombre</label>
            <input type="text" id="equipo-nombre" placeholder="Ej.: Vendedor D"
              value={nombre} onChange={(e) => setNombre(e.target.value)} />
          </div>
          <div className="campo">
            <label htmlFor="equipo-rol">Rol</label>
            <select id="equipo-rol" value={rol} onChange={(e) => setRol(e.target.value)}>
              <option value="vendedor">Vendedor de mostrador</option>
              <option value="tecnico">Técnico a domicilio</option>
            </select>
          </div>
          <div className="campo">
            <label htmlFor="equipo-ingreso">Fecha de ingreso</label>
            <input type="date" id="equipo-ingreso" value={ingreso}
              onChange={(e) => setIngreso(e.target.value)} />
          </div>
        </div>
        <button type="button" className="btn btn-oro" onClick={agregar}>Agregar persona</button>
      </section>
    </>
  );
}

export function VistaDatos({ ctx }) {
  const { estado } = ctx;
  const e = estado.entidades;
  const [importarTexto, setImportarTexto] = useState("");
  const [confirmarImportar, setConfirmarImportar] = useState(null);
  const [confirmarReset, setConfirmarReset] = useState(false);
  const aplicados = e.comandos.filter((c) => c.estado === "Aplicado").length;
  const rechazados = e.comandos.filter((c) => c.estado === "Rechazado").length;
  const pruebas = correrPruebasDominio();

  function exportarCsvOperaciones() {
    const lineas = ["nro;fecha;tipo;linea_o_trabajo;persona;quincena;estado;total;comision_neta"];
    e.operaciones.forEach((o) => {
      lineas.push([o.nroCorrelativo, fmtFechaHora(o.fechaHora), "venta", LINEAS[o.linea],
        nombrePersona(estado, o.personaId), o.quincenaId, o.estado,
        o.total, o.comisionNeta].join(";"));
    });
    e.ordenes.forEach((o) => {
      lineas.push([o.nroCorrelativo, fmtFechaHora(o.fechaHora), "domicilio", o.tipo,
        nombrePersona(estado, o.personaId), o.quincenaId, o.estado,
        o.total, o.comisionNeta].join(";"));
    });
    descargar("operaciones-la-cerrajeria.csv", lineas.join("\n"), "text/csv");
    ctx.mostrarToast("CSV de operaciones descargado (" + (lineas.length - 1) + " registros).");
  }
  function copiar() {
    const texto = JSON.stringify(estado);
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(texto).then(
        () => ctx.mostrarToast("Copia copiada al portapapeles."),
        () => ctx.mostrarToast("No se pudo copiar; descargá el JSON."));
    } else {
      ctx.mostrarToast("Portapapeles no disponible; descargá el JSON.");
    }
  }
  function importar() {
    const texto = importarTexto.trim();
    if (!texto) { ctx.mostrarMensaje("error", "Pegá primero el JSON de la copia."); return; }
    let obj;
    try { obj = JSON.parse(texto); }
    catch {
      ctx.mostrarMensaje("error", "Copia inválida: no es JSON válido. No se restauró nada.");
      return;
    }
    const problema = validarSnapshot(obj);
    if (problema) {
      ctx.mostrarMensaje("error", "Copia inválida: " + problema + " No se restauró nada.");
      return;
    }
    if (confirmarImportar !== texto) { setConfirmarImportar(texto); return; }
    const nuevo = obj.schemaVersion === 1 ? migrarV1aV2(obj) : obj;
    normalizarEstado(nuevo);
    try { persistir(nuevo); }
    catch (err) {
      ctx.mostrarMensaje("error", "No se pudo guardar la copia restaurada: " + err.message);
      return;
    }
    setConfirmarImportar(null);
    setImportarTexto("");
    ctx.reemplazarEstado(nuevo);
    ctx.mostrarMensaje("ok",
      "Copia restaurada" +
      (obj.schemaVersion === 1 ? " y migrada de v1 a v2 preservando ids y cantidades" : "") +
      " (revisión " + nuevo.revision + ").");
  }
  function restablecer() {
    if (!confirmarReset) { setConfirmarReset(true); return; }
    const semilla = crearSemilla();
    try { persistir(semilla); } catch { /* queda en memoria */ }
    setConfirmarReset(false);
    ctx.reemplazarEstado(semilla);
    ctx.mostrarMensaje("ok",
      "Datos semilla restablecidos: 6 quincenas y unas 400 operaciones sintéticas.");
  }

  return (
    <>
      <h2 className="titulo">Datos y respaldo</h2>
      <p className="bajada">
        Snapshot versionada en localStorage: <code>schemaVersion {estado.schemaVersion}</code>{" "}
        · revisión <b>{estado.revision}</b>. Acceso local sin verificación de identidad.
      </p>
      <div className="kpis">
        <Kpi etiqueta="Quincenas" clase="kpi-metal" valor={String(e.quincenas.length)}
          pie={e.quincenas.filter((q) => q.estado === "Cerrada").length + " cerradas"} />
        <Kpi etiqueta="Operaciones + órdenes" valor={String(e.operaciones.length + e.ordenes.length)}
          pie={e.operaciones.length + " ventas · " + e.ordenes.length + " domicilios"} />
        <Kpi etiqueta="Devoluciones" clase="kpi-rojo" valor={String(e.devoluciones.length)}
          pie={e.devoluciones.filter((d) => {
            const q = e.quincenas.find((x) => x.id === d.quincenaOperacion);
            return q && q.estado === "Cerrada";
          }).length + " sobre quincenas cerradas"} />
        <Kpi etiqueta="Comandos" clase="kpi-verde" valor={String(e.comandos.length)}
          pie={aplicados + " aplicados · " + rechazados + " rechazados"} />
      </div>
      <section className="card">
        <h3>Copia de seguridad</h3>
        <p className="bajada mb-3">
          Descargá la copia completa o pegá una para restaurar. Una copia inválida no
          restaura nada (sin restauración parcial) y una copia v1 se migra a v2
          preservando ids y cantidades.
        </p>
        <div className="fila-btns mb-[13px]">
          <button type="button" className="btn btn-oro"
            onClick={() => {
              descargar("la-cerrajeria-copia-rev" + estado.revision + ".json",
                JSON.stringify(estado, null, 2));
              ctx.mostrarToast("Copia descargada (revisión " + estado.revision + ").");
            }}>
            Descargar copia JSON
          </button>
          <button type="button" className="btn btn-suave" onClick={copiar}>
            Copiar copia al portapapeles
          </button>
          <button type="button" className="btn btn-suave" onClick={exportarCsvOperaciones}>
            Descargar CSV de operaciones
          </button>
        </div>
        <div className="campo">
          <label htmlFor="importar-texto">Restaurar desde una copia</label>
          <textarea id="importar-texto" rows="5" placeholder="Pegá aquí el JSON de la copia…"
            value={importarTexto}
            onChange={(ev) => { setImportarTexto(ev.target.value); setConfirmarImportar(null); }} />
        </div>
        <button type="button" className="btn" onClick={importar}>
          {confirmarImportar
            ? "Copia válida. Tocá de nuevo para restaurar"
            : "Restaurar copia"}
        </button>
      </section>
      <section className="card">
        <h3>Pruebas de robustez</h3>
        <label className="check">
          <input type="checkbox" checked={ctx.simularFallo}
            onChange={(ev) => ctx.setSimularFallo(ev.target.checked)} />
          Simular fallo del adaptador de guardado
        </label>
        <p className="bajada my-[6px] mb-[13px]">
          Con el fallo activo, el próximo guardado conserva el estado anterior y el
          borrador con el mismo id de comando para reintentar.
        </p>
        <button type="button" className="btn btn-rojo" onClick={restablecer}>
          {confirmarReset
            ? "¿Seguro? Se reemplaza todo por la semilla — tocá de nuevo"
            : "Restablecer datos semilla"}
        </button>
      </section>
      <section className="card">
        <h3>Pruebas de dominio</h3>
        <p className="bajada mb-3">
          Fixtures aisladas con datos sintéticos; no tocan el estado guardado.{" "}
          {pruebas.filter((t) => t.ok).length} de {pruebas.length} en verde.
        </p>
        <div className="planilla">
          {pruebas.map((t) => (
            <div className="fila" key={t.nombre}>
              <div>
                <span className="nombre">{t.ok ? "✓ " : "✗ "}{t.nombre}</span>{" "}
                <Pill estado={t.ok ? "Pasa" : "Falla"} />
                <div className="detalle">{t.detalle}</div>
              </div>
            </div>
          ))}
        </div>
      </section>
      <section className="card">
        <h3>Modelo y transiciones válidas</h3>
        <p>
          <b>Entidades:</b> Persona, Operación (mostrador), OrdenDomicilio, Quincena,
          Liquidación, Devolución, Anticipo, Ajuste/Descuento, Cierre, Comando, Evento y
          Propuesta. Cada comando guarda id, tipo, entidad, actor, instante, revisión
          esperada y datos; cada evento, comando origen, estado anterior y nuevo, efecto y motivo.
        </p>
        <div className="planilla">
          {[
            ["Operación", "Registrada → Liquidada (cierre) · Registrada → Devuelta (devolución total) · Registrada → Anulada · En revisión → Registrada (aprobada) o Anulada (rechazada)"],
            ["Quincena", "Abierta → Cerrada, irreversible. Cerrada no admite operaciones nuevas ni cambios retroactivos."],
            ["Liquidación", "Pendiente de pago → Pagada, a mano. Neto nunca negativo: el saldo pasa a la siguiente."],
            ["Anticipo", "Pendiente → Aplicado una sola vez, en la primera liquidación que cierra después de su fecha."],
            ["Propuesta", "Pendiente → Aprobada o Rechazada, con creador y decisor distintos. Nada se aplica antes de aprobar."],
          ].map(([nombre, detalle]) => (
            <div className="fila" key={nombre}>
              <div>
                <span className="nombre">{nombre}</span>
                <div className="detalle">{detalle}</div>
              </div>
            </div>
          ))}
        </div>
        <p>
          <b>Reglas que no se rompen:</b> la comisión a domicilio sale solo de la mano de
          obra; precios y reglas se congelan al confirmar y los cambios afectan solo a
          operaciones futuras; una corrección crea un ajuste vinculado y no reescribe el
          historial; archivar oculta sin borrar; los totales se derivan siempre de los
          registros de origen, sin contadores independientes.
        </p>
      </section>
      <section className="card">
        <h3>Comandos recientes</h3>
        {e.comandos.length === 0 ? (
          <Vacio titulo="Sin comandos">Todavía no se ejecutó ninguno.</Vacio>
        ) : (
          <div className="planilla">
            {e.comandos.slice().reverse().slice(0, 12).map((c) => (
              <div className="fila" key={c.id + c.instante}>
                <div>
                  <span className="nombre">{c.tipo}</span> <Pill estado={c.estado} />
                  <div className="detalle">
                    <code>{c.id}</code> · {nombrePersona(estado, c.actorId)} · revisión
                    esperada {c.revisionEsperada} · {c.resultado || ""}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
      <section className="card">
        <h3>Eventos recientes</h3>
        {estado.eventos.length === 0 ? (
          <Vacio titulo="Sin eventos">El historial está vacío.</Vacio>
        ) : (
          <div className="planilla">
            {estado.eventos.slice().reverse().slice(0, 12).map((ev) => (
              <div className="fila" key={ev.id}>
                <div>
                  <span className="nombre">{ev.entidad}</span>
                  <div className="detalle">
                    {ev.estadoAnterior} → {ev.estadoNuevo} · {ev.motivo}
                    {ev.efecto && ev.efecto !== ev.motivo ? " · efecto: " + ev.efecto : ""}
                    {" · " + fmtFechaHora(ev.instante)}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
      <section className="card">
        <h3>README</h3>
        <p>
          <b>Cómo correr:</b> <code>npm install</code> y <code>npm run dev</code> para
          desarrollo, o <code>npm run build</code> + <code>npm run preview</code> para la
          versión de producción (React + Vite + Tailwind CSS). En el primer arranque se
          siembra solo si no existe la clave propia de la app en localStorage
          (<code>{LS_KEY}</code>) y todo queda en este dispositivo.
        </p>
        <p>
          <b>Datos sintéticos:</b> 6 quincenas con unas 400 operaciones, 8 devoluciones
          (2 sobre quincenas cerradas), 3 anticipos, 1 operación En revisión, 6 comandos
          (5 aplicados y 1 rechazado), 3 propuestas (pendiente, rechazada y de ajuste sin
          aplicar) y 1 cierre. Vendedor A, Técnico A y el resto son personas de ejemplo;
          ningún dato es de un comercio real. Para volver a empezar, «Restablecer datos semilla».
        </p>
        <p>
          <b>Acceso y clave del panel:</b> acceso local sin verificación de identidad — se
          entra eligiendo un rol, sin contraseña, y no hay clave que cambiar. La clave de
          guardado es <code>{LS_KEY}</code>: para cambiarla, editá la constante{" "}
          <code>LS_KEY</code> en <code>src/domain/dominio.js</code> (la copia anterior
          queda intacta bajo la clave vieja). Si el comercio necesita clave por persona o
          datos compartidos entre dispositivos, hace falta una versión con servidor y cuentas.
        </p>
        <p>
          <b>Catálogo:</b> copia común $3.500, doble paleta $6.000, seguridad $12.000,
          codificada de auto $45.000; cerradura de embutir $38.000, multipunto $160.000,
          candado 50 mm $14.000, cerrojo de sobreponer $27.000; insumos mayoristas: llaves
          vírgenes por caja de 50 $40.000 y cilindros $11.000. Domicilio: apertura desde
          $30.000, cambio de combinación $25.000, reparación $28.000, instalación $35.000,
          más materiales.
        </p>
        <p>
          <b>Reglas:</b> copias con comisión fija $500 (común y doble paleta) / $1.500
          (seguridad) / $5.000 (codificada), cerraduras 6% después del descuento, insumos
          2%, domicilio 25% sobre mano de obra (nunca materiales) y +5 puntos nocturno
          (21:00–7:00) o domingo. Descuento mayor al 10% y hasta 15% queda En revisión.
          Reglas y precios se editan en la sección Reglas y afectan solo a operaciones futuras.
        </p>
        <p>
          <b>Persistencia:</b> snapshot versionada (schemaVersion, revision, entidades,
          eventos, comandos aplicados). Se guarda primero y recién después se muestra el
          éxito; si el guardado falla, quedan el estado anterior, el formulario y el mismo
          id de comando para reintentar. Una copia v1 se migra a v2 y una inválida no
          restaura nada. localStorage no excluye ediciones simultáneas entre computadoras.
        </p>
      </section>
    </>
  );
}
