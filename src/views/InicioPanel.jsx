import { useState } from "react";
import {
  LINEAS, crearSemilla, etiquetaQuincena, filasLiquidacion, fmt$, fmtPct,
  nombrePersona, persistir, quincenaActualId, resumenQuincena,
} from "../domain/dominio.js";
import { Kpi, Pill, descargar } from "../components/ui.jsx";

function IconoLlave() {
  return (
    <svg className="w-11 h-11 text-bronced" viewBox="0 0 24 24" fill="none"
      stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
      <circle cx="8" cy="14" r="5" />
      <path d="M11.5 10.5 21 1M17 5l3 3M14.5 7.5l2.5 2.5" />
    </svg>
  );
}

const ROLES = [
  ["vendedor", "Vendedor de mostrador", "Cargá ventas de copias, cerraduras e insumos y mirá tu comisión acumulada."],
  ["tecnico", "Técnico a domicilio", "Guardá tus órdenes, con franja diurna o nocturna, y sabé cuánto te toca por cada una."],
  ["encargado", "Encargado", "Devoluciones, reglas de comisión, anticipos, cierre de quincena y métricas."],
];

export function VistaInicio({ ctx }) {
  const { estado, errorCarga, copiaCruda } = ctx;
  const [confirmarReset, setConfirmarReset] = useState(false);
  return (
    <div className="inicio">
      <div className="wrap pt-11 max-w-[880px]">
        <p className="cond text-bronce text-[1.15rem] tracking-[.14em] m-0">
          LA CERRAJERÍA · CENTRO DE CÓRDOBA
        </p>
        <h1 className="cond font-bold uppercase leading-[.95] m-0 text-[clamp(2.6rem,9vw,4.4rem)]">
          Ventas y<br />comisiones<br /><span className="text-bronce">de llaves</span>
        </h1>
        <p className="text-[#C8CDD2] text-[1.08rem] mt-3 mb-[6px] max-w-[34em]">
          Registrá ventas de mostrador y salidas a domicilio, y liquidá las comisiones
          de vendedores y técnicos por quincena.
        </p>
        <div className="flex gap-[10px] items-start rounded-xl px-[15px] py-[13px] my-[22px] mb-[26px] border-[1.5px] border-[rgba(201,162,39,.65)] bg-[rgba(201,162,39,.14)]">
          <span aria-hidden="true" className="text-[1.3rem]">⚠</span>
          <div>
            <b className="text-bronce">Acceso local sin verificación de identidad.</b>{" "}
            Elegís un rol y entrás sin contraseña. Los datos se guardan solo en este
            dispositivo (localStorage) y la primera vez se cargan datos sintéticos de ejemplo.
          </div>
        </div>
        {errorCarga && (
          <div className="msg msg-error">
            <b>La copia guardada en este navegador no es válida:</b> {errorCarga}{" "}
            No se restauró nada ni se resembró automáticamente. Podés descargar la copia
            cruda para revisarla o restablecer los datos semilla (reemplaza solo la clave de esta app).
            <div className="fila-btns mt-[11px]">
              <button type="button" className="btn btn-suave btn-chico"
                onClick={() => descargar("la-cerrajeria-copia-cruda.json", copiaCruda || "")}>
                Descargar copia cruda
              </button>
              <button type="button" className="btn btn-rojo btn-chico"
                onClick={() => {
                  if (!confirmarReset) { setConfirmarReset(true); return; }
                  const semilla = crearSemilla();
                  try {
                    persistir(semilla);
                    ctx.reemplazarEstado(semilla, { limpiarErrorCarga: true });
                  } catch (err) {
                    ctx.mostrarToast("No se pudo guardar la semilla: " + err.message);
                  }
                }}>
                {confirmarReset ? "¿Seguro? Tocá de nuevo para restablecer" : "Restablecer datos semilla"}
              </button>
            </div>
          </div>
        )}
        <h2 className="cond uppercase text-2xl m-0 mb-[13px] font-semibold">¿Cómo entrás?</h2>
        <div className="grid gap-[14px] grid-cols-1 min-[720px]:grid-cols-3">
          {ROLES.map(([rol, titulo, desc]) => (
            <button key={rol} type="button" className="rol-card" onClick={() => ctx.entrar(rol)}>
              <IconoLlave />
              <h2 className="cond mt-[26px] mb-1 text-[1.7rem] uppercase text-metal font-semibold">{titulo}</h2>
              <p className="m-0 text-[#5A6167] text-[.95rem]">{desc}</p>
              <span className="inline-block mt-[14px] font-black text-bronced">Entrar →</span>
            </button>
          ))}
        </div>
        <p className="text-[#9AA2A9] text-[.9rem] mt-7">
          Quincena actual: <b>{etiquetaQuincena(quincenaActualId())}</b> · Revisión de datos{" "}
          {estado.revision} · {estado.entidades.operaciones.length} operaciones y{" "}
          {estado.entidades.ordenes.length} órdenes cargadas.
        </p>
      </div>
    </div>
  );
}

export function VistaPanel({ ctx }) {
  const { estado, rol, personaId } = ctx;
  const qid = quincenaActualId();
  const r = resumenQuincena(estado, qid);
  const q = estado.entidades.quincenas.find((x) => x.id === qid);
  const filas = filasLiquidacion(estado, qid);
  const miFila = filas.find((f) => f.personaId === personaId);
  const sumaNetos = filas.reduce((s, f) => s + f.neto, 0);
  const comEnLiquidaciones = filas.reduce((s, f) => s + f.comisionMostrador + f.comisionDomicilio, 0);
  const diferencia = r.comisiones - comEnLiquidaciones;
  const enRevision = estado.entidades.operaciones.filter((o) => o.estado === "En revisión");
  const anticiposPend = estado.entidades.anticipos.filter((a) => a.estado === "Pendiente");
  return (
    <>
      <h2 className="titulo">Panel de la quincena</h2>
      <p className="bajada">
        Quincena <b>{etiquetaQuincena(qid)}</b> {q && <Pill estado={q.estado} />} · Hola,{" "}
        <b>{nombrePersona(estado, personaId)}</b>.
      </p>
      {q && q.estado === "Cerrada" && (
        <div className="msg msg-aviso">
          Esta quincena ya está cerrada. Las operaciones nuevas deben cargarse con fecha de una quincena abierta.
        </div>
      )}
      <div className="kpis">
        <Kpi etiqueta="Facturación" valor={fmt$(r.facturacion)}
          pie={r.cantOperaciones + " ventas · " + r.totalOrdenes + " domicilios"} />
        <Kpi etiqueta="Comisiones devengadas" clase="kpi-verde" valor={fmt$(r.comisiones)}
          pie={r.facturacion ? fmtPct(r.comisiones / r.facturacion * 100) + " de la facturación" : "Sin datos"} />
        <Kpi etiqueta="Órdenes nocturnas / domingo" clase="kpi-metal" valor={String(r.nocturnas)}
          pie={r.totalOrdenes ? fmtPct(r.nocturnas / r.totalOrdenes * 100) + " de los domicilios" : "Sin datos"} />
        <Kpi etiqueta="En revisión" clase="kpi-rojo" valor={String(enRevision.length)}
          pie={enRevision.length
            ? "Descuentos mayores al " + estado.entidades.reglas.descuentoRevisionPct + "%"
            : "Nada pendiente"} />
      </div>
      {miFila && rol !== "encargado" && (
        <div className="te-tocan mb-4">
          <div>
            <div className="cond text-[1.3rem] uppercase font-semibold">Tu liquidación estimada</div>
            <div className="text-[#C8CDD2] text-[.93rem]">
              Comisiones {fmt$(miFila.comisionMostrador + miFila.comisionDomicilio)}
              {miFila.ajustes ? " · ajustes " + fmt$(miFila.ajustes) : ""}
              {miFila.anticipos ? " · anticipos −" + fmt$(miFila.anticipos) : ""}
              {miFila.saldoAnterior ? " · saldo anterior −" + fmt$(miFila.saldoAnterior) : ""}
            </div>
          </div>
          <div className="monto">{fmt$(miFila.neto)}</div>
        </div>
      )}
      <div className="grid2">
        <section className="card">
          <h3>Facturación por línea</h3>
          <div className="planilla">
            {Object.keys(LINEAS).map((l) => {
              const d = r.porLinea[l];
              return (
                <div className="fila" key={l}>
                  <div>
                    <span className="nombre">{LINEAS[l]}</span>
                    <div className="detalle">
                      {d.cantidad} operaciones · comisión {fmt$(d.comision)} (
                      {d.facturacion ? fmtPct(d.comision / d.facturacion * 100) : "Sin datos"})
                    </div>
                  </div>
                  <div className="monto monto-grande">{fmt$(d.facturacion)}</div>
                </div>
              );
            })}
            <div className="fila fila-total">
              <div className="nombre">Total quincena</div>
              <div className="monto monto-grande text-bronced">{fmt$(r.facturacion)}</div>
            </div>
          </div>
        </section>
        <section className="card">
          <h3>Conciliación con liquidaciones</h3>
          <div className="planilla">
            {filas.map((f) => (
              <div className="fila" key={f.id}>
                <div>
                  <span className="nombre">{nombrePersona(estado, f.personaId)}</span>
                  <div className="detalle">
                    {f.cantOperaciones} ventas · {f.cantOrdenes} domicilios
                    {f.anticipos ? " · anticipo −" + fmt$(f.anticipos) : ""}
                    {f.saldoArrastrado ? " · saldo a la siguiente " + fmt$(f.saldoArrastrado) : ""}
                  </div>
                </div>
                <div className="monto monto-grande">{fmt$(f.neto)}</div>
              </div>
            ))}
            <div className="fila">
              <div>Comisiones del panel (misma quincena)</div>
              <div className="monto">{fmt$(r.comisiones)}</div>
            </div>
            <div className="fila">
              <div>Comisiones en liquidaciones (mostrador + domicilio)</div>
              <div className="monto">{fmt$(comEnLiquidaciones)}</div>
            </div>
            <div className="fila">
              <div>Diferencia de conciliación</div>
              <div className={"monto " + (diferencia === 0 ? "text-verde" : "text-rojo")}>{fmt$(diferencia)}</div>
            </div>
            <div className="fila fila-total">
              <div>
                <span className="nombre">Suma de liquidaciones (neto)</span>
                <div className="detalle">
                  {diferencia === 0
                    ? "El panel concilia con la suma de liquidaciones; el neto descuenta ajustes, anticipos y saldos."
                    : "No concilia: revisar devoluciones o ajustes."}
                </div>
              </div>
              <div className="monto monto-grande text-verde">{fmt$(sumaNetos)}</div>
            </div>
          </div>
          {rol === "encargado" ? (
            <div className="fila-btns mt-[14px]">
              <button type="button" className="btn btn-oro" onClick={() => ctx.irA("liquidaciones")}>Ir a liquidaciones</button>
              <button type="button" className="btn btn-suave" onClick={() => ctx.irA("metricas")}>Ver métricas</button>
            </div>
          ) : (
            <div className="fila-btns mt-[14px]">
              <button type="button" className="btn btn-oro" onClick={() => ctx.irA("operaciones")}>Ver mis operaciones</button>
            </div>
          )}
        </section>
      </div>
      {anticiposPend.length > 0 && rol === "encargado" && (
        <section className="card">
          <h3>Anticipos pendientes de descontar</h3>
          <div className="planilla">
            {anticiposPend.map((a) => (
              <div className="fila" key={a.id}>
                <div>
                  <span className="nombre">{nombrePersona(estado, a.personaId)}</span>
                  <div className="detalle">quincena {etiquetaQuincena(a.quincenaId)}</div>
                </div>
                <div className="monto monto-grande">{fmt$(a.monto)}</div>
              </div>
            ))}
          </div>
        </section>
      )}
    </>
  );
}
