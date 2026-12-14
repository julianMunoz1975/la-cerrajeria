import { useMemo, useState } from "react";
import {
  BARRIOS, LINEAS, TIPOS_DOMICILIO, aInputLocal, comisionDomicilio,
  comisionMostrador, esNocturnaODomingo, fmt$, nombrePersona, uid,
} from "../domain/dominio.js";
import { accionGuardarOrden, accionRegistrarVenta } from "../domain/acciones.js";
import { Vacio } from "../components/ui.jsx";

export function VistaVenta({ ctx }) {
  const { estado, rol, personaId } = ctx;
  const reglas = estado.entidades.reglas;
  const [linea, setLinea] = useState("copias");
  const [carrito, setCarrito] = useState([]);
  const [itemId, setItemId] = useState(
    () => estado.entidades.catalogo.find((c) => c.linea === "copias")?.id || "");
  const [cantidad, setCantidad] = useState(1);
  const [descuento, setDescuento] = useState(0);
  const [fecha, setFecha] = useState(() => aInputLocal(new Date()));
  const [vendedorId, setVendedorId] = useState(
    () => estado.entidades.personas.find((p) => p.rol === "vendedor" && !p.archivada)?.id || personaId);
  const [borradorId, setBorradorId] = useState(() => uid("cmd-venta"));

  const itemsLinea = estado.entidades.catalogo.filter((c) => c.linea === linea);
  const bruto = carrito.reduce((s, it) => s + it.precio * it.cantidad, 0);
  const desc = parseFloat(descuento) || 0;
  const total = Math.round(bruto * (1 - desc / 100));
  const comision = comisionMostrador(carrito, desc, reglas);

  function cambiarLinea(nueva) {
    setLinea(nueva);
    setCarrito([]);
    setItemId(estado.entidades.catalogo.find((c) => c.linea === nueva)?.id || "");
  }
  function agregarItem() {
    const item = estado.entidades.catalogo.find((c) => c.id === itemId);
    if (!item) return;
    const cant = Math.max(1, parseInt(cantidad, 10) || 1);
    setCarrito((prev) => {
      const existente = prev.find((it) => it.catalogoId === item.id);
      if (existente)
        return prev.map((it) => it.catalogoId === item.id ? { ...it, cantidad: it.cantidad + cant } : it);
      return [...prev, {
        catalogoId: item.id, nombre: item.nombre, linea: item.linea,
        precio: item.precio, cantidad: cant, fijaKey: item.fijaKey || null,
      }];
    });
  }
  function registrar() {
    if (!carrito.length) { ctx.mostrarMensaje("error", "Agregá al menos un ítem del catálogo."); return; }
    if (!fecha) { ctx.mostrarMensaje("error", "Completá la fecha y hora de la operación."); return; }
    if (desc < 0 || desc > reglas.descuentoMaxPct) {
      ctx.mostrarMensaje("error", "El descuento debe estar entre 0% y " + reglas.descuentoMaxPct + "%.");
      return;
    }
    const fechaISO = new Date(fecha).toISOString();
    /* Precios y reglas vigentes al confirmar quedan congelados en la operación. */
    const items = carrito.map((it) => {
      const vigente = estado.entidades.catalogo.find((c) => c.id === it.catalogoId);
      return {
        catalogoId: it.catalogoId, nombre: vigente ? vigente.nombre : it.nombre,
        linea: it.linea, precio: vigente ? vigente.precio : it.precio,
        cantidad: it.cantidad, fijaKey: vigente ? (vigente.fijaKey || null) : it.fijaKey,
      };
    });
    const brutoFinal = items.reduce((s, it) => s + it.precio * it.cantidad, 0);
    const datos = {
      linea, items, descuentoPct: desc,
      total: Math.round(brutoFinal * (1 - desc / 100)),
      personaId: rol === "encargado" ? vendedorId : personaId, fechaHora: fechaISO,
    };
    const comando = {
      id: borradorId, tipo: "RegistrarVenta", entidad: "Operación",
      actorId: personaId, revisionEsperada: ctx.revisionFormulario, datos,
    };
    const r = ctx.ejecutar(comando, accionRegistrarVenta(comando, { ...datos, fechaISO }));
    if (r.ok) {
      setCarrito([]);
      setBorradorId(uid("cmd-venta"));
      ctx.irA("operaciones");
    }
    /* Si falla, el formulario y el id de borrador quedan como estaban. */
  }

  return (
    <>
      <h2 className="titulo">Nueva operación</h2>
      <p className="bajada">
        Venta de mostrador de <b>{nombrePersona(estado, personaId)}</b>. Copias con comisión
        fija (común y doble paleta {fmt$(reglas.copiaComun)}, seguridad {fmt$(reglas.copiaSeguridad)},
        codificada {fmt$(reglas.copiaCodificada)}); cerraduras {reglas.cerradurasPct}% e
        insumos {reglas.insumosPct}%. Descuento mayor al {reglas.descuentoRevisionPct}% y
        hasta {reglas.descuentoMaxPct}% queda <b>En revisión</b>.
      </p>
      <section className="card">
        {rol === "encargado" && (
          <div className="campo">
            <label htmlFor="venta-persona">Vendedor que realiza la venta</label>
            <select id="venta-persona" value={vendedorId} onChange={(e) => setVendedorId(e.target.value)}>
              {estado.entidades.personas
                .filter((p) => p.rol === "vendedor" && !p.archivada)
                .map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}
            </select>
          </div>
        )}
        <div className="grid2">
          <div className="campo">
            <label htmlFor="venta-linea">Línea</label>
            <select id="venta-linea" value={linea} onChange={(e) => cambiarLinea(e.target.value)}>
              {["copias", "cerraduras", "insumos"].map((l) => (
                <option key={l} value={l}>{LINEAS[l]}</option>
              ))}
            </select>
          </div>
          <div className="campo">
            <label htmlFor="venta-fecha">Fecha y hora</label>
            <input type="datetime-local" id="venta-fecha" value={fecha}
              onChange={(e) => setFecha(e.target.value)} />
          </div>
        </div>
        <div className="grid3">
          <div className="campo min-[680px]:col-span-2">
            <label htmlFor="venta-item">Ítem del catálogo</label>
            <select id="venta-item" value={itemId} onChange={(e) => setItemId(e.target.value)}>
              {itemsLinea.map((c) => {
                const com = c.fijaKey
                  ? "comisión fija " + fmt$(reglas[c.fijaKey])
                  : "comisión " + (linea === "cerraduras" ? reglas.cerradurasPct : reglas.insumosPct) + "%";
                return (
                  <option key={c.id} value={c.id}>
                    {c.nombre} — {fmt$(c.precio)} ({com})
                  </option>
                );
              })}
            </select>
          </div>
          <div className="campo">
            <label htmlFor="venta-cantidad">Cantidad</label>
            <input type="number" id="venta-cantidad" min="1" max="99" inputMode="numeric"
              value={cantidad} onChange={(e) => setCantidad(e.target.value)} />
          </div>
        </div>
        <button type="button" className="btn btn-suave" onClick={agregarItem}>+ Agregar ítem</button>
        <div className="mt-4">
          {carrito.length === 0 ? (
            <Vacio titulo="Sin ítems todavía">Elegí un ítem del catálogo y agregalo a la operación.</Vacio>
          ) : (
            <div className="planilla">
              {carrito.map((it, i) => (
                <div className="fila" key={it.catalogoId}>
                  <div>
                    <span className="nombre">{it.nombre}</span> × {it.cantidad}
                    <div className="detalle">{LINEAS[it.linea]} · {fmt$(it.precio)} c/u</div>
                  </div>
                  <div className="flex gap-[10px] items-center">
                    <span className="monto">{fmt$(it.precio * it.cantidad)}</span>
                    <button type="button" className="btn btn-rojo btn-chico"
                      aria-label={"Quitar " + it.nombre}
                      onClick={() => setCarrito(carrito.filter((_, j) => j !== i))}>
                      Quitar
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
        <div className="grid2 mt-4">
          <div className="campo">
            <label htmlFor="venta-descuento">
              Descuento % <span className="hint">(máx. {reglas.descuentoMaxPct}%)</span>
            </label>
            <input type="number" id="venta-descuento" min="0" max={reglas.descuentoMaxPct}
              step="0.5" inputMode="decimal" value={descuento}
              onChange={(e) => setDescuento(e.target.value)} />
          </div>
          <div className="campo">
            <label>Total y comisión</label>
            <div className="planilla">
              <div className="fila"><div>Subtotal</div><div className="monto">{fmt$(bruto)}</div></div>
              <div className="fila">
                <div className="nombre">Total a cobrar</div>
                <div className="monto monto-grande">{fmt$(total)}</div>
              </div>
              <div className="fila">
                <div>Tu comisión estimada</div>
                <div className="monto text-verde">{fmt$(comision)}</div>
              </div>
            </div>
          </div>
        </div>
        {desc > reglas.descuentoMaxPct ? (
          <div className="msg msg-error">
            El descuento supera el máximo permitido ({reglas.descuentoMaxPct}%).
          </div>
        ) : desc > reglas.descuentoRevisionPct ? (
          <div className="msg msg-aviso">
            Con {desc}% de descuento la operación quedará <b>En revisión</b> y la comisión
            se devenga cuando el encargado la apruebe.
          </div>
        ) : null}
        <button type="button" className="btn btn-oro text-[1.08rem] px-7 py-[13px]" onClick={registrar}>
          Registrar venta
        </button>
      </section>
    </>
  );
}

export function VistaOrden({ ctx }) {
  const { estado, rol, personaId } = ctx;
  const reglas = estado.entidades.reglas;
  const [tipo, setTipo] = useState(TIPOS_DOMICILIO[0].nombre);
  const [barrio, setBarrio] = useState(BARRIOS[0]);
  const [franja, setFranja] = useState("Diurna");
  const [fecha, setFecha] = useState(() => aInputLocal(new Date()));
  const [manoObra, setManoObra] = useState(TIPOS_DOMICILIO[0].manoObraBase);
  const [materiales, setMateriales] = useState(0);
  const [detalle, setDetalle] = useState("");
  const [tecnicoId, setTecnicoId] = useState(
    () => estado.entidades.personas.find((p) => p.rol === "tecnico" && !p.archivada)?.id || personaId);
  const [borradorId, setBorradorId] = useState(() => uid("cmd-orden"));

  const mano = parseInt(manoObra, 10) || 0;
  const mat = parseInt(materiales, 10) || 0;
  const fechaISO = fecha ? new Date(fecha).toISOString() : new Date().toISOString();
  const cd = useMemo(
    () => comisionDomicilio(mano, fechaISO, franja, reglas),
    [mano, fechaISO, franja, reglas]);
  const recargo = esNocturnaODomingo(fechaISO, franja);

  function guardar() {
    if (mano <= 0) { ctx.mostrarMensaje("error", "La mano de obra debe ser mayor a $0."); return; }
    if (mat < 0) { ctx.mostrarMensaje("error", "Los materiales no pueden ser negativos."); return; }
    const datos = {
      tipo, barrio, franja, detalleMateriales: detalle.trim(),
      manoObra: mano, materiales: mat,
      personaId: rol === "encargado" ? tecnicoId : personaId, fechaHora: fechaISO,
    };
    const comando = {
      id: borradorId, tipo: "GuardarOrdenDomicilio", entidad: "OrdenDomicilio",
      actorId: personaId, revisionEsperada: ctx.revisionFormulario, datos,
    };
    const r = ctx.ejecutar(comando, accionGuardarOrden(comando, { ...datos, fechaISO }));
    if (r.ok) {
      setBorradorId(uid("cmd-orden"));
      ctx.irA("operaciones");
    }
  }

  return (
    <>
      <h2 className="titulo">Nueva orden a domicilio</h2>
      <p className="bajada">
        Salida de <b>{nombrePersona(estado, personaId)}</b>. Tu comisión es el{" "}
        {reglas.domicilioPct}% de la <b>mano de obra</b> (nunca de los materiales), con
        +{reglas.recargoNocturnoPts} puntos si es nocturna (21:00–7:00) o domingo.
      </p>
      <section className="card">
        {rol === "encargado" && (
          <div className="campo">
            <label htmlFor="orden-persona">Técnico que realiza la orden</label>
            <select id="orden-persona" value={tecnicoId} onChange={(e) => setTecnicoId(e.target.value)}>
              {estado.entidades.personas
                .filter((p) => p.rol === "tecnico" && !p.archivada)
                .map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}
            </select>
          </div>
        )}
        <div className="grid2">
          <div className="campo">
            <label htmlFor="orden-tipo">Tipo de trabajo</label>
            <select id="orden-tipo" value={tipo} onChange={(e) => {
              setTipo(e.target.value);
              const t = TIPOS_DOMICILIO.find((x) => x.nombre === e.target.value);
              if (t) setManoObra(t.manoObraBase);
            }}>
              {TIPOS_DOMICILIO.map((t) => (
                <option key={t.nombre} value={t.nombre}>
                  {t.nombre} — mano de obra desde {fmt$(t.manoObraBase)}
                </option>
              ))}
            </select>
          </div>
          <div className="campo">
            <label htmlFor="orden-barrio">Barrio</label>
            <select id="orden-barrio" value={barrio} onChange={(e) => setBarrio(e.target.value)}>
              {BARRIOS.map((b) => <option key={b}>{b}</option>)}
            </select>
          </div>
          <div className="campo">
            <label htmlFor="orden-franja">Franja</label>
            <select id="orden-franja" value={franja} onChange={(e) => setFranja(e.target.value)}>
              <option>Diurna</option>
              <option>Nocturna</option>
            </select>
          </div>
          <div className="campo">
            <label htmlFor="orden-fecha">Fecha y hora</label>
            <input type="datetime-local" id="orden-fecha" value={fecha}
              onChange={(e) => setFecha(e.target.value)} />
          </div>
          <div className="campo">
            <label htmlFor="orden-mano">Mano de obra $</label>
            <input type="number" id="orden-mano" min="0" step="500" inputMode="numeric"
              value={manoObra} onChange={(e) => setManoObra(e.target.value)} />
          </div>
          <div className="campo">
            <label htmlFor="orden-materiales">
              Materiales $ <span className="hint">(no generan comisión)</span>
            </label>
            <input type="number" id="orden-materiales" min="0" step="500" inputMode="numeric"
              value={materiales} onChange={(e) => setMateriales(e.target.value)} />
          </div>
          <div className="campo min-[680px]:col-span-2">
            <label htmlFor="orden-detalle-materiales">
              Detalle de materiales <span className="hint">(qué se instaló; no genera comisión)</span>
            </label>
            <input type="text" id="orden-detalle-materiales" placeholder="Ej.: cerradura de embutir"
              value={detalle} onChange={(e) => setDetalle(e.target.value)} />
          </div>
        </div>
        <div className="te-tocan my-[6px] mb-4">
          <div>
            <div className="cond text-[1.3rem] uppercase font-semibold">
              Te tocan {fmt$(cd.monto)} por esta orden
            </div>
            <div className="text-[#C8CDD2] text-[.93rem]">
              {cd.pct}% sobre mano de obra {fmt$(mano)}
              {recargo ? " (incluye +" + reglas.recargoNocturnoPts + " pts por nocturna/domingo)" : ""}
              {" · materiales " + fmt$(mat) + " sin comisión · total al cliente " + fmt$(mano + mat)}
            </div>
          </div>
          <div className="monto">{fmt$(cd.monto)}</div>
        </div>
        <button type="button" className="btn btn-oro text-[1.08rem] px-7 py-[13px]" onClick={guardar}>
          Guardar orden
        </button>
      </section>
    </>
  );
}
