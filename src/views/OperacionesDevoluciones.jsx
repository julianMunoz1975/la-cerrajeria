import { useMemo, useState } from "react";
import {
  LINEAS, etiquetaQuincena, fmt$, fmtFecha, fmtFechaHora, nombrePersona,
  quincenaActualId, quincenaSiguiente, uid,
} from "../domain/dominio.js";
import {
  accionAnularRegistro, accionArchivarRegistro, accionCrearAjuste,
  accionDecidirRevision, accionRegistrarDevolucion,
} from "../domain/acciones.js";
import { Pill, Vacio } from "../components/ui.jsx";

export function VistaOperaciones({ ctx }) {
  const { estado, rol, personaId } = ctx;
  const [filtroEstado, setFiltroEstado] = useState("todas");
  const [filtroPersona, setFiltroPersona] = useState("todas");
  const [verArchivadas, setVerArchivadas] = useState(false);
  const qid = quincenaActualId();

  const comisionAcumulada = estado.entidades.operaciones.concat(estado.entidades.ordenes)
    .filter((o) => (rol === "encargado" || o.personaId === personaId) &&
      o.quincenaId === qid && (o.estado === "Registrada" || o.estado === "Liquidada"))
    .reduce((s, o) => s + o.comisionNeta, 0);

  const regs = useMemo(() => {
    const todos = [
      ...estado.entidades.operaciones.map((o) => ({ tipoReg: "venta", o })),
      ...estado.entidades.ordenes.map((o) => ({ tipoReg: "orden", o })),
    ].filter(({ o }) => {
      if (rol !== "encargado" && o.personaId !== personaId) return false;
      if (rol === "encargado" && filtroPersona !== "todas" && o.personaId !== filtroPersona) return false;
      if (filtroEstado !== "todas" && o.estado !== filtroEstado) return false;
      if (!verArchivadas && o.archivada) return false;
      return true;
    });
    todos.sort((a, b) => (a.o.fechaHora < b.o.fechaHora ? 1 : -1));
    return todos;
  }, [estado, rol, personaId, filtroEstado, filtroPersona, verArchivadas]);

  function comandoSimple(tipo, entidad, datos, accion) {
    const comando = {
      id: uid("cmd"), tipo, entidad, actorId: personaId,
      revisionEsperada: estado.revision, datos,
    };
    ctx.ejecutar(comando, accion(comando));
  }

  const mostrar = regs.slice(0, 60);
  return (
    <>
      <h2 className="titulo">{rol === "encargado" ? "Operaciones" : "Mis operaciones"}</h2>
      <p className="bajada">
        Comisión acumulada de la quincena actual
        {rol === "encargado" ? " (todo el equipo)" : " de " + nombrePersona(estado, personaId)}:{" "}
        <b>{fmt$(comisionAcumulada)}</b>. Las operaciones En revisión no devengan hasta ser aprobadas.
      </p>
      <div className="barra-filtros">
        <div className="campo">
          <label htmlFor="filtro-estado">Estado</label>
          <select id="filtro-estado" value={filtroEstado} onChange={(e) => setFiltroEstado(e.target.value)}>
            {["todas", "Registrada", "En revisión", "Liquidada", "Devuelta", "Anulada"].map((es) => (
              <option key={es} value={es}>{es === "todas" ? "Todos los estados" : es}</option>
            ))}
          </select>
        </div>
        {rol === "encargado" && (
          <div className="campo">
            <label htmlFor="filtro-persona">Persona</label>
            <select id="filtro-persona" value={filtroPersona} onChange={(e) => setFiltroPersona(e.target.value)}>
              <option value="todas">Todo el equipo</option>
              {estado.entidades.personas.filter((p) => p.rol !== "encargado")
                .map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}
            </select>
          </div>
        )}
        <label className="check pb-2">
          <input type="checkbox" checked={verArchivadas}
            onChange={(e) => setVerArchivadas(e.target.checked)} />
          Ver archivadas
        </label>
      </div>
      {regs.length === 0 ? (
        <Vacio titulo="Sin operaciones para este filtro">
          Probá con otro estado{verArchivadas ? "" : ", o activá «Ver archivadas»"}.
        </Vacio>
      ) : (
        <section className="card">
          <div className="planilla">
            {mostrar.map(({ tipoReg, o }) => {
              const esVenta = tipoReg === "venta";
              const titulo = esVenta
                ? "N.º " + o.nroCorrelativo + " · " + LINEAS[o.linea] + " — " +
                  o.items.map((it) => it.nombre + " ×" + it.cantidad).join(", ")
                : "N.º " + o.nroCorrelativo + " · " + o.tipo + " — " + o.barrio;
              const detalle = fmtFechaHora(o.fechaHora) + " · " + nombrePersona(estado, o.personaId) +
                " · quincena " + etiquetaQuincena(o.quincenaId) +
                (esVenta
                  ? (o.descuentoPct ? " · descuento " + o.descuentoPct + "%" : "") +
                    (o.devueltoAcumulado ? " · devuelto " + fmt$(o.devueltoAcumulado) : "")
                  : " · " + o.franja + (o.recargo ? " (+recargo)" : "") +
                    " · mano de obra " + fmt$(o.manoObra) +
                    " · materiales " + fmt$(o.materiales) +
                    (o.detalleMateriales ? " (" + o.detalleMateriales + ")" : "") +
                    " · " + o.pctAplicado + "% s/mano de obra") +
                (o.archivada ? " · archivada" : "");
              return (
                <div className="fila" key={o.id}>
                  <div>
                    <span className="nombre">{titulo}</span> <Pill estado={o.estado} />
                    <div className="detalle">{detalle}</div>
                    <div className="detalle">
                      Comisión: <b>
                        {fmt$(o.comisionNeta)}
                        {o.estado === "En revisión" ? " (pendiente de aprobación)" : ""}
                      </b>
                    </div>
                    <div className="fila-btns mt-[7px]">
                      {rol === "encargado" && o.estado === "En revisión" && esVenta && (
                        <>
                          <button type="button" className="btn btn-verde btn-chico"
                            onClick={() => comandoSimple("AprobarOperacion", "Operación", { id: o.id },
                              (c) => accionDecidirRevision(c, o.id, true))}>
                            Aprobar
                          </button>
                          <button type="button" className="btn btn-rojo btn-chico"
                            onClick={() => comandoSimple("RechazarOperacion", "Operación", { id: o.id },
                              (c) => accionDecidirRevision(c, o.id, false))}>
                            Rechazar
                          </button>
                        </>
                      )}
                      {rol === "encargado" && o.estado === "Registrada" && (
                        <button type="button" className="btn btn-rojo btn-chico"
                          onClick={() => comandoSimple("Anular",
                            esVenta ? "Operación" : "OrdenDomicilio", { id: o.id },
                            (c) => accionAnularRegistro(c, tipoReg, o.id))}>
                          Anular
                        </button>
                      )}
                      <button type="button" className="btn btn-suave btn-chico"
                        onClick={() => comandoSimple("Archivar",
                          esVenta ? "Operación" : "OrdenDomicilio", { id: o.id },
                          (c) => accionArchivarRegistro(c, tipoReg, o.id))}>
                        {o.archivada ? "Desarchivar" : "Archivar"}
                      </button>
                    </div>
                  </div>
                  <div className="monto monto-grande">{fmt$(o.total)}</div>
                </div>
              );
            })}
          </div>
          {regs.length > mostrar.length && (
            <p className="text-gris mt-3 mb-0">
              Mostrando las {mostrar.length} más recientes de {regs.length}.
              Filtrá por estado o persona para acotar.
            </p>
          )}
        </section>
      )}
    </>
  );
}

export function VistaDevoluciones({ ctx }) {
  const { estado, personaId } = ctx;
  const candidatas = estado.entidades.operaciones
    .filter((o) => (o.estado === "Registrada" || o.estado === "Liquidada") &&
      o.total - o.devueltoAcumulado > 0)
    .sort((a, b) => (a.fechaHora < b.fechaHora ? 1 : -1))
    .slice(0, 80);
  const [operacionId, setOperacionId] = useState(() => candidatas[0]?.id || "");
  const [tipo, setTipo] = useState("total");
  const [montoParcial, setMontoParcial] = useState(0);
  const [motivo, setMotivo] = useState("");
  const [borradorId, setBorradorId] = useState(() => uid("cmd-dev"));
  const [ajuPersona, setAjuPersona] = useState(
    () => estado.entidades.personas.find((p) => p.rol !== "encargado")?.id || "");
  const [ajuMonto, setAjuMonto] = useState(0);
  const [ajuConcepto, setAjuConcepto] = useState("");

  const op = estado.entidades.operaciones.find((o) => o.id === operacionId) || candidatas[0];
  const saldo = op ? op.total - op.devueltoAcumulado : 0;
  const monto = tipo === "total" ? saldo : Math.min(saldo, parseInt(montoParcial, 10) || 0);
  const comRestada = op && saldo > 0 ? Math.round(op.comisionNeta * monto / saldo) : 0;
  const q = op ? estado.entidades.quincenas.find((x) => x.id === op.quincenaId) : null;
  let aplicaEn = null;
  if (op && q && q.estado === "Cerrada") {
    aplicaEn = quincenaSiguiente(op.quincenaId);
    let guarda = 0;
    let qq = estado.entidades.quincenas.find((x) => x.id === aplicaEn);
    while (qq && qq.estado === "Cerrada" && guarda++ < 240) {
      aplicaEn = quincenaSiguiente(aplicaEn);
      qq = estado.entidades.quincenas.find((x) => x.id === aplicaEn);
    }
  }

  function registrar() {
    if (!op || monto <= 0) {
      ctx.mostrarMensaje("error", "El monto a devolver debe ser mayor a $0.");
      return;
    }
    const datos = { operacionId: op.id, tipo, monto, motivo: motivo.trim() };
    const comando = {
      id: borradorId, tipo: "RegistrarDevolucion", entidad: "Devolución",
      actorId: personaId, revisionEsperada: ctx.revisionFormulario, datos,
    };
    const r = ctx.ejecutar(comando, accionRegistrarDevolucion(comando, datos));
    if (r.ok) { setBorradorId(uid("cmd-dev")); setMotivo(""); }
  }
  function crearAjuste() {
    const montoAju = parseInt(ajuMonto, 10) || 0;
    if (!montoAju) { ctx.mostrarMensaje("error", "El ajuste debe tener un monto distinto de $0."); return; }
    if (!ajuConcepto.trim()) { ctx.mostrarMensaje("error", "Escribí el concepto del ajuste."); return; }
    const datos = { personaId: ajuPersona, monto: montoAju, concepto: ajuConcepto.trim() };
    const comando = {
      id: uid("cmd-aju"), tipo: "CrearAjuste", entidad: "Ajuste",
      actorId: personaId, revisionEsperada: estado.revision, datos,
    };
    const r = ctx.ejecutar(comando, accionCrearAjuste(comando, datos));
    if (r.ok) { setAjuMonto(0); setAjuConcepto(""); }
  }

  const devs = estado.entidades.devoluciones.slice()
    .sort((a, b) => (a.fechaHora < b.fechaHora ? 1 : -1));
  const ajustes = estado.entidades.ajustes.concat(estado.entidades.descuentos);
  return (
    <>
      <h2 className="titulo">Devoluciones</h2>
      <p className="bajada">
        En quincena abierta la devolución resta la comisión en el acto. Sobre una quincena
        cerrada no se reescribe el historial: genera un descuento en la quincena siguiente.
      </p>
      <section className="card">
        <h3>Registrar devolución</h3>
        {candidatas.length === 0 ? (
          <Vacio titulo="Sin operaciones devolvibles">
            No hay ventas registradas o liquidadas con saldo.
          </Vacio>
        ) : (
          <>
            <div className="campo">
              <label htmlFor="dev-operacion">Operación</label>
              <select id="dev-operacion" value={op?.id || ""} onChange={(e) => setOperacionId(e.target.value)}>
                {candidatas.map((o) => {
                  const qo = estado.entidades.quincenas.find((x) => x.id === o.quincenaId);
                  return (
                    <option key={o.id} value={o.id}>
                      N.º {o.nroCorrelativo} · {LINEAS[o.linea]} · {fmt$(o.total)} ·{" "}
                      {nombrePersona(estado, o.personaId)} · {fmtFecha(o.fechaHora)} · quincena{" "}
                      {qo ? qo.estado.toLowerCase() : ""}
                    </option>
                  );
                })}
              </select>
            </div>
            <div className="grid3">
              <div className="campo">
                <label htmlFor="dev-tipo">Tipo</label>
                <select id="dev-tipo" value={tipo} onChange={(e) => setTipo(e.target.value)}>
                  <option value="total">Total</option>
                  <option value="parcial">Parcial</option>
                </select>
              </div>
              <div className="campo">
                <label htmlFor="dev-monto">
                  Monto a devolver $ <span className="hint">(solo parcial)</span>
                </label>
                <input type="number" id="dev-monto" min="0" step="100" inputMode="numeric"
                  disabled={tipo === "total"} value={montoParcial}
                  onChange={(e) => setMontoParcial(e.target.value)} />
              </div>
              <div className="campo">
                <label htmlFor="dev-motivo">Motivo</label>
                <input type="text" id="dev-motivo" placeholder="Ej.: cerradura con falla"
                  value={motivo} onChange={(e) => setMotivo(e.target.value)} />
              </div>
            </div>
            <div className={"msg mb-[14px] " + (q && q.estado === "Cerrada" ? "msg-aviso" : "msg-info")}>
              {q && q.estado === "Cerrada" ? (
                <>La operación es de una quincena <b>cerrada</b>: se genera un descuento de{" "}
                  <b>{fmt$(comRestada)}</b> en la próxima quincena abierta (
                  {etiquetaQuincena(aplicaEn)}).</>
              ) : (
                <>Quincena abierta: se restan <b>{fmt$(comRestada)}</b> de comisión ahora mismo.</>
              )}{" "}
              Devolución: <b>{fmt$(monto)}</b>.
            </div>
            <button type="button" className="btn btn-oro" onClick={registrar}>
              Registrar devolución
            </button>
          </>
        )}
      </section>
      <section className="card">
        <h3>Corrección con ajuste vinculado</h3>
        <p className="bajada mb-[13px]">
          Las correcciones no reescriben el historial: crean un ajuste vinculado a la
          operación que impacta en la quincena abierta.
        </p>
        <div className="grid3">
          <div className="campo">
            <label htmlFor="aju-persona">Persona</label>
            <select id="aju-persona" value={ajuPersona} onChange={(e) => setAjuPersona(e.target.value)}>
              {estado.entidades.personas.filter((p) => p.rol !== "encargado")
                .map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}
            </select>
          </div>
          <div className="campo">
            <label htmlFor="aju-monto">
              Monto $ <span className="hint">(puede ser negativo)</span>
            </label>
            <input type="number" id="aju-monto" step="100" inputMode="numeric"
              value={ajuMonto} onChange={(e) => setAjuMonto(e.target.value)} />
          </div>
          <div className="campo">
            <label htmlFor="aju-concepto">Concepto</label>
            <input type="text" id="aju-concepto" placeholder="Ej.: comisión omitida"
              value={ajuConcepto} onChange={(e) => setAjuConcepto(e.target.value)} />
          </div>
        </div>
        <button type="button" className="btn btn-suave" onClick={crearAjuste}>Crear ajuste</button>
      </section>
      <section className="card">
        <h3>Devoluciones registradas ({devs.length})</h3>
        {devs.length === 0 ? (
          <Vacio titulo="Sin devoluciones">Todavía no se registró ninguna.</Vacio>
        ) : (
          <div className="planilla">
            {devs.slice(0, 30).map((d) => (
              <div className="fila" key={d.id}>
                <div>
                  <span className="nombre">N.º {d.nroCorrelativo} · devolución {d.tipo}</span>{" "}
                  <Pill estado={d.tipo === "total" ? "Devuelta" : "Registrada"} />
                  <div className="detalle">
                    {nombrePersona(estado, d.personaId)} · {d.motivo || "Sin motivo"} · comisión
                    restada {fmt$(d.comisionRestada)} · aplica en quincena{" "}
                    {etiquetaQuincena(d.aplicaEnQuincena)}
                  </div>
                </div>
                <div className="monto monto-grande text-rojo">−{fmt$(d.monto)}</div>
              </div>
            ))}
          </div>
        )}
      </section>
      <section className="card">
        <h3>Ajustes y descuentos ({ajustes.length})</h3>
        {ajustes.length === 0 ? (
          <Vacio titulo="Sin ajustes">No hay correcciones ni descuentos cargados.</Vacio>
        ) : (
          <div className="planilla">
            {ajustes.slice().reverse().slice(0, 30).map((a) => (
              <div className="fila" key={a.id}>
                <div>
                  <span className="nombre">{a.concepto}</span>
                  <div className="detalle">
                    {nombrePersona(estado, a.personaId)} · quincena {etiquetaQuincena(a.quincenaId)}
                  </div>
                </div>
                <div className={"monto monto-grande " + (a.monto < 0 ? "text-rojo" : "text-verde")}>
                  {fmt$(a.monto)}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </>
  );
}
