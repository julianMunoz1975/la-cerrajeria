import { useState } from "react";
import {
  aInputLocal, etiquetaQuincena, filasLiquidacion, fmt$, fmtFecha,
  nombrePersona, quincenaActualId, uid,
} from "../domain/dominio.js";
import {
  accionCambiarReglas, accionCerrarQuincena, accionDecidirPropuesta,
  accionMarcarPagada, accionRegistrarAnticipo,
} from "../domain/acciones.js";
import { Pill, SelectorQuincena, Vacio, descargar } from "../components/ui.jsx";

function CampoNumero({ id, etiqueta, valor, paso = "1", onChange }) {
  return (
    <div className="campo">
      <label htmlFor={id}>{etiqueta}</label>
      <input type="number" id={id} step={paso} min="0" inputMode="decimal"
        value={valor} onChange={(e) => onChange(e.target.value)} />
    </div>
  );
}

export function VistaReglas({ ctx }) {
  const { estado, personaId } = ctx;
  const [reglas, setReglas] = useState(() => ({ ...estado.entidades.reglas }));
  const [precios, setPrecios] = useState(() =>
    Object.fromEntries(estado.entidades.catalogo.map((c) => [c.id, c.precio])));
  const [borradorId, setBorradorId] = useState(() => uid("cmd-reg"));
  const set = (k) => (v) => setReglas((r) => ({ ...r, [k]: v }));

  function guardar() {
    const nuevas = Object.fromEntries(
      Object.entries(reglas).map(([k, v]) => [k, parseFloat(v)]));
    if (Object.values(nuevas).some((v) => isNaN(v) || v < 0)) {
      ctx.mostrarMensaje("error", "Todas las reglas deben ser números mayores o iguales a 0.");
      return;
    }
    if (nuevas.descuentoMaxPct < nuevas.descuentoRevisionPct) {
      ctx.mostrarMensaje("error", "El descuento máximo no puede ser menor que el umbral de revisión.");
      return;
    }
    const preciosNum = Object.fromEntries(
      Object.entries(precios).map(([k, v]) => [k, Math.round(parseFloat(v))]));
    if (Object.values(preciosNum).some((v) => isNaN(v) || v < 0)) {
      ctx.mostrarMensaje("error", "Todos los precios deben ser números mayores o iguales a 0.");
      return;
    }
    const datos = { reglas: nuevas, precios: preciosNum };
    const comando = {
      id: borradorId, tipo: "CambiarReglas", entidad: "Reglas",
      actorId: personaId, revisionEsperada: ctx.revisionFormulario, datos,
    };
    const r = ctx.ejecutar(comando, accionCambiarReglas(comando, datos));
    if (r.ok) setBorradorId(uid("cmd-reg"));
  }
  function decidirPropuesta(p, aprobar) {
    const comando = {
      id: uid("cmd-pro"), tipo: "DecidirPropuesta", entidad: "Propuesta",
      actorId: personaId, revisionEsperada: estado.revision,
      datos: { id: p.id, aprobar },
    };
    ctx.ejecutar(comando, accionDecidirPropuesta(comando, p.id, aprobar, personaId));
  }

  const propuestas = estado.entidades.propuestas;
  return (
    <>
      <h2 className="titulo">Reglas de comisión</h2>
      <div className="msg msg-aviso">
        <b>Afecta solo a operaciones futuras.</b> Cada operación congela precios y reglas al
        confirmarse; cambiar un porcentaje no toca lo ya registrado ni las quincenas cerradas.
      </div>
      <section className="card">
        <h3>Copias — comisión fija por unidad</h3>
        <div className="grid3">
          <CampoNumero id="reg-copia-comun" etiqueta="Copia común $" paso="50"
            valor={reglas.copiaComun} onChange={set("copiaComun")} />
          <CampoNumero id="reg-copia-doble-paleta" etiqueta="Copia doble paleta $" paso="50"
            valor={reglas.copiaDoblePaleta} onChange={set("copiaDoblePaleta")} />
          <CampoNumero id="reg-copia-seguridad" etiqueta="Copia de seguridad $" paso="50"
            valor={reglas.copiaSeguridad} onChange={set("copiaSeguridad")} />
          <CampoNumero id="reg-copia-codificada" etiqueta="Copia codificada de auto $" paso="100"
            valor={reglas.copiaCodificada} onChange={set("copiaCodificada")} />
        </div>
        <h3>Porcentajes</h3>
        <div className="grid3">
          <CampoNumero id="reg-cerraduras" etiqueta="Cerraduras %" paso="0.5"
            valor={reglas.cerradurasPct} onChange={set("cerradurasPct")} />
          <CampoNumero id="reg-insumos" etiqueta="Insumos %" paso="0.5"
            valor={reglas.insumosPct} onChange={set("insumosPct")} />
          <CampoNumero id="reg-domicilio" etiqueta="Domicilio % sobre mano de obra" paso="0.5"
            valor={reglas.domicilioPct} onChange={set("domicilioPct")} />
          <CampoNumero id="reg-recargo" etiqueta="Recargo nocturno/domingo (puntos)" paso="0.5"
            valor={reglas.recargoNocturnoPts} onChange={set("recargoNocturnoPts")} />
          <CampoNumero id="reg-desc-revision" etiqueta="Descuento que pasa a revisión %" paso="0.5"
            valor={reglas.descuentoRevisionPct} onChange={set("descuentoRevisionPct")} />
          <CampoNumero id="reg-desc-max" etiqueta="Descuento máximo %" paso="0.5"
            valor={reglas.descuentoMaxPct} onChange={set("descuentoMaxPct")} />
        </div>
        <h3>Precios del catálogo (afectan solo a operaciones futuras)</h3>
        <div className="grid3">
          {estado.entidades.catalogo.map((c) => (
            <CampoNumero key={c.id} id={"reg-precio-" + c.id} etiqueta={c.nombre + " $"} paso="100"
              valor={precios[c.id]}
              onChange={(v) => setPrecios((p) => ({ ...p, [c.id]: v }))} />
          ))}
        </div>
        <button type="button" className="btn btn-oro" onClick={guardar}>
          Guardar reglas y precios
        </button>
      </section>
      <section className="card">
        <h3>Propuestas de cambio</h3>
        {propuestas.length === 0 ? (
          <Vacio titulo="Sin propuestas">No hay cambios propuestos.</Vacio>
        ) : (
          <div className="planilla">
            {propuestas.map((p) => (
              <div className="fila" key={p.id}>
                <div>
                  <span className="nombre">{p.registro} · v{p.version}</span>{" "}
                  <Pill estado={p.decision} />
                  <div className="detalle">
                    {p.cambios}
                    {p.motivo ? " · motivo: " + p.motivo : ""}
                    {p.creadorId ? " · propuso " + nombrePersona(estado, p.creadorId) : ""}
                    {p.decisorId ? " · decidió " + nombrePersona(estado, p.decisorId) : ""}
                  </div>
                  {p.decision === "Pendiente" && (
                    <div className="fila-btns mt-[7px]">
                      <button type="button" className="btn btn-verde btn-chico"
                        onClick={() => decidirPropuesta(p, true)}>
                        Aprobar y aplicar
                      </button>
                      <button type="button" className="btn btn-rojo btn-chico"
                        onClick={() => decidirPropuesta(p, false)}>
                        Rechazar
                      </button>
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </>
  );
}

export function VistaAnticipos({ ctx }) {
  const { estado, personaId } = ctx;
  const [personaSel, setPersonaSel] = useState(
    () => estado.entidades.personas.find((p) => p.rol !== "encargado")?.id || "");
  const [monto, setMonto] = useState(30000);
  const [fecha, setFecha] = useState(() => aInputLocal(new Date()).slice(0, 10));
  const [borradorId, setBorradorId] = useState(() => uid("cmd-ant"));

  function registrar() {
    const montoNum = parseInt(monto, 10) || 0;
    if (montoNum <= 0) { ctx.mostrarMensaje("error", "El anticipo debe ser mayor a $0."); return; }
    if (!fecha) { ctx.mostrarMensaje("error", "Completá la fecha del anticipo."); return; }
    const fechaISO = new Date(fecha + "T12:00:00").toISOString();
    const datos = { personaId: personaSel, monto: montoNum, fecha: fechaISO };
    const comando = {
      id: borradorId, tipo: "RegistrarAnticipo", entidad: "Anticipo",
      actorId: personaId, revisionEsperada: ctx.revisionFormulario, datos,
    };
    const r = ctx.ejecutar(comando, accionRegistrarAnticipo(comando, { ...datos, fechaISO }));
    if (r.ok) setBorradorId(uid("cmd-ant"));
  }

  const lista = estado.entidades.anticipos.slice()
    .sort((a, b) => (a.fecha < b.fecha ? 1 : -1));
  return (
    <>
      <h2 className="titulo">Anticipos</h2>
      <p className="bajada">
        Cada anticipo se descuenta una sola vez, en la primera liquidación que se cierra
        después de su fecha. Si supera la comisión, el neto queda en $0 y el saldo pasa a
        la quincena siguiente.
      </p>
      <section className="card">
        <h3>Registrar anticipo</h3>
        <div className="grid3">
          <div className="campo">
            <label htmlFor="ant-persona">Persona</label>
            <select id="ant-persona" value={personaSel} onChange={(e) => setPersonaSel(e.target.value)}>
              {estado.entidades.personas.filter((p) => p.rol !== "encargado")
                .map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}
            </select>
          </div>
          <div className="campo">
            <label htmlFor="ant-monto">Monto $</label>
            <input type="number" id="ant-monto" min="0" step="1000" inputMode="numeric"
              value={monto} onChange={(e) => setMonto(e.target.value)} />
          </div>
          <div className="campo">
            <label htmlFor="ant-fecha">Fecha</label>
            <input type="date" id="ant-fecha" value={fecha}
              onChange={(e) => setFecha(e.target.value)} />
          </div>
        </div>
        <button type="button" className="btn btn-oro" onClick={registrar}>Registrar anticipo</button>
      </section>
      <section className="card">
        <h3>Anticipos cargados ({lista.length})</h3>
        {lista.length === 0 ? (
          <Vacio titulo="Sin anticipos">Todavía no se registró ninguno.</Vacio>
        ) : (
          <div className="planilla">
            {lista.map((a) => (
              <div className="fila" key={a.id}>
                <div>
                  <span className="nombre">{nombrePersona(estado, a.personaId)}</span>{" "}
                  <Pill estado={a.estado} />
                  <div className="detalle">
                    {fmtFecha(a.fecha)} · quincena {etiquetaQuincena(a.quincenaId)}
                    {a.aplicadoEnLiquidacion
                      ? " · descontado en su liquidación"
                      : " · se descuenta al cerrar la quincena"}
                  </div>
                </div>
                <div className="monto monto-grande">{fmt$(a.monto)}</div>
              </div>
            ))}
          </div>
        )}
      </section>
    </>
  );
}

function FilaLiq({ etiqueta, monto }) {
  return (
    <div className="fila">
      <div>{etiqueta}</div>
      <div className={"monto" + (monto < 0 ? " text-rojo" : "")}>{fmt$(monto)}</div>
    </div>
  );
}

export function VistaLiquidaciones({ ctx }) {
  const { estado, personaId } = ctx;
  const [qid, setQid] = useState(() => quincenaActualId());
  const [confirmarCierre, setConfirmarCierre] = useState(null);
  const q = estado.entidades.quincenas.find((x) => x.id === qid);
  const filas = filasLiquidacion(estado, qid);
  const totalNeto = filas.reduce((s, f) => s + f.neto, 0);

  function descargarCsv() {
    const lineas = ["persona;quincena;comision_mostrador;comision_domicilio;ajustes;anticipos;saldo_anterior;neto;saldo_siguiente;estado"];
    filas.forEach((f) => {
      lineas.push([nombrePersona(estado, f.personaId), etiquetaQuincena(qid),
        f.comisionMostrador, f.comisionDomicilio, f.ajustes, f.anticipos,
        f.saldoAnterior, f.neto, f.saldoArrastrado, f.estado].join(";"));
    });
    descargar("liquidaciones-" + qid + ".csv", lineas.join("\n"), "text/csv");
    ctx.mostrarToast("CSV de liquidaciones descargado; concilia con esta pantalla.");
  }
  function cerrar() {
    const comando = {
      id: uid("cmd-cierre"), tipo: "CerrarQuincena", entidad: "Quincena",
      actorId: personaId, revisionEsperada: estado.revision, datos: { quincenaId: qid },
    };
    setConfirmarCierre(null);
    ctx.ejecutar(comando, accionCerrarQuincena(comando, qid, personaId));
  }
  function pagar(f) {
    const comando = {
      id: uid("cmd-pago"), tipo: "MarcarPagada", entidad: "Liquidación",
      actorId: personaId, revisionEsperada: estado.revision, datos: { id: f.id },
    };
    ctx.ejecutar(comando, accionMarcarPagada(comando, f.id));
  }

  return (
    <>
      <h2 className="titulo">Liquidaciones por quincena</h2>
      <p className="bajada">
        Comisión de mostrador + domicilio + ajustes − anticipos − saldo anterior.
        El neto nunca es negativo: el saldo pasa a la quincena siguiente.
      </p>
      <div className="barra-filtros">
        <div className="campo">
          <label htmlFor="liq-quincena">Quincena</label>
          <SelectorQuincena id="liq-quincena" estado={estado} valor={qid}
            onChange={(v) => { setQid(v); setConfirmarCierre(null); }} />
        </div>
        <div className="pb-1">{q && <Pill estado={q.estado} />}</div>
      </div>
      {q && q.estado === "Cerrada" && (
        <div className="msg msg-aviso">
          Esta quincena ya está cerrada. No admite operaciones nuevas ni cambios retroactivos;
          las correcciones van como ajuste en la quincena abierta.
        </div>
      )}
      {filas.length === 0 ? (
        <Vacio titulo="Sin liquidaciones">No hay personas para liquidar en esta quincena.</Vacio>
      ) : (
        <>
          {filas.map((f) => (
            <section className="card" key={f.id}>
              <div className="flex justify-between gap-3 flex-wrap items-center">
                <h3 className="m-0">
                  {nombrePersona(estado, f.personaId)} <Pill estado={f.estado} />
                </h3>
                <div className="monto monto-grande text-bronced">{fmt$(f.neto)}</div>
              </div>
              <div className="planilla mt-[10px]">
                <FilaLiq etiqueta={"Comisión mostrador (" + f.cantOperaciones + " ventas)"}
                  monto={f.comisionMostrador} />
                {f.detalle && (
                  <>
                    <FilaLiq etiqueta={"· Copias (" + f.detalle.copias.cantidad + ", monto fijo)"}
                      monto={f.detalle.copias.comision} />
                    <FilaLiq etiqueta={"· Cerraduras (" + f.detalle.cerraduras.cantidad + ")"}
                      monto={f.detalle.cerraduras.comision} />
                    <FilaLiq etiqueta={"· Insumos (" + f.detalle.insumos.cantidad + ")"}
                      monto={f.detalle.insumos.comision} />
                  </>
                )}
                <FilaLiq etiqueta={"Comisión domicilio (" + f.cantOrdenes + " órdenes, solo mano de obra)"}
                  monto={f.comisionDomicilio} />
                {f.detalle && (
                  <FilaLiq
                    etiqueta={"· Base elegible: mano de obra (materiales " +
                      fmt$(f.detalle.domicilio.materiales) + " sin comisión)"}
                    monto={f.detalle.domicilio.baseManoObra} />
                )}
                {f.ajustes ? <FilaLiq etiqueta="Ajustes y descuentos" monto={f.ajustes} /> : null}
                {f.anticipos ? <FilaLiq etiqueta="Anticipos descontados" monto={-f.anticipos} /> : null}
                {f.saldoAnterior
                  ? <FilaLiq etiqueta="Saldo arrastrado de la quincena anterior" monto={-f.saldoAnterior} />
                  : null}
                {f.saldoArrastrado
                  ? <FilaLiq etiqueta="Saldo que pasa a la quincena siguiente" monto={f.saldoArrastrado} />
                  : null}
                <div className="fila fila-total">
                  <div className="nombre">Neto a pagar</div>
                  <div className="monto monto-grande">{fmt$(f.neto)}</div>
                </div>
              </div>
              {q && q.estado === "Cerrada" && f.estado === "Pendiente" && (
                <div className="fila-btns mt-[13px]">
                  <button type="button" className="btn btn-verde" onClick={() => pagar(f)}>
                    Marcar como Pagada
                  </button>
                </div>
              )}
            </section>
          ))}
          <section className="card">
            <div className="planilla">
              <div className="fila fila-total" style={{ borderTop: "none" }}>
                <div>
                  <span className="nombre">Total de la quincena</span>
                  <div className="detalle">Concilia con el panel de la misma quincena.</div>
                </div>
                <div className="monto monto-grande text-verde">{fmt$(totalNeto)}</div>
              </div>
            </div>
          </section>
          <div className="fila-btns mb-4">
            <button type="button" className="btn btn-suave" onClick={descargarCsv}>
              Descargar CSV de la quincena
            </button>
          </div>
        </>
      )}
      {q && q.estado === "Abierta" && (
        confirmarCierre === qid ? (
          <div className="msg msg-error">
            <b>Cierre irreversible.</b> Al cerrar «{q.etiqueta}» las operaciones quedan
            liquidadas, los anticipos se descuentan una vez y no se podrán cargar
            operaciones con fecha de esta quincena.
            <div className="fila-btns mt-[11px]">
              <button type="button" className="btn btn-rojo" onClick={cerrar}>
                Sí, cerrar quincena
              </button>
              <button type="button" className="btn btn-suave"
                onClick={() => setConfirmarCierre(null)}>
                Cancelar
              </button>
            </div>
          </div>
        ) : (
          <>
            <button type="button" className="btn btn-oro text-[1.08rem] px-7 py-[13px]"
              onClick={() => setConfirmarCierre(qid)}>
              Cerrar quincena
            </button>
            <p className="text-gris">
              El cierre es irreversible y genera las liquidaciones de cada persona.
            </p>
          </>
        )
      )}
    </>
  );
}
