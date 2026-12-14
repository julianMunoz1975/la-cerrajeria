/* Acciones de dominio: cada una devuelve la función `aplicar(estado)` que
   ejecutarComando corre sobre una copia. Validan estado previo y lanzan
   Error con el motivo si la transición no es válida (sin escritura).
   Precios y reglas vigentes al confirmar quedan congelados en el registro. */
import {
  asegurarQuincena, calcularFilasLiquidacion, comisionDomicilio,
  comisionMostrador, esNocturnaODomingo, etiquetaQuincena, fmt$,
  nombrePersona, quincenaAbiertaDesde, quincenaActualId, quincenaIdDe,
  quincenaSiguiente, registrarEvento, uid,
} from "./dominio.js";

const copia = (x) => JSON.parse(JSON.stringify(x));

export function accionRegistrarVenta(comando, { linea, items, descuentoPct, fechaISO, personaId }) {
  return (estado) => {
    const q = asegurarQuincena(estado, fechaISO);
    if (q.estado === "Cerrada")
      throw new Error("Esta quincena ya está cerrada (" + q.etiqueta +
        "). No admite operaciones nuevas; cargá la venta con fecha de una quincena abierta.");
    const reglasVigentes = copia(estado.entidades.reglas);
    const bruto = items.reduce((s, it) => s + it.precio * it.cantidad, 0);
    const total = Math.round(bruto * (1 - descuentoPct / 100));
    const com = comisionMostrador(items, descuentoPct, reglasVigentes);
    const estadoOp = descuentoPct > reglasVigentes.descuentoRevisionPct ? "En revisión" : "Registrada";
    const nro = estado.entidades.proximoNro++;
    estado.entidades.operaciones.push({
      id: "op-" + nro, nroCorrelativo: nro, fechaHora: fechaISO, linea, items,
      descuentoPct, total, personaId, estado: estadoOp, quincenaId: q.id,
      comision: com, comisionNeta: com, devueltoAcumulado: 0,
      reglasCongeladas: reglasVigentes, archivada: false,
    });
    registrarEvento(estado, comando.id, "Operación N.º " + nro, "—", estadoOp,
      estadoOp === "En revisión" ? "Descuento del " + descuentoPct + "%" : "Venta de mostrador");
    return "Venta N.º " + nro + " registrada por " + fmt$(total) +
      (estadoOp === "En revisión" ? " — quedó En revisión." : " — comisión " + fmt$(com) + ".");
  };
}

export function accionGuardarOrden(comando, datos) {
  const { tipo, barrio, franja, detalleMateriales, manoObra, materiales, personaId, fechaISO } = datos;
  return (estado) => {
    const q = asegurarQuincena(estado, fechaISO);
    if (q.estado === "Cerrada")
      throw new Error("Esta quincena ya está cerrada (" + q.etiqueta +
        "). No admite órdenes nuevas; cargá la orden con fecha de una quincena abierta.");
    const reglasVigentes = copia(estado.entidades.reglas);
    const cd = comisionDomicilio(manoObra, fechaISO, franja, reglasVigentes);
    const nro = estado.entidades.proximoNro++;
    estado.entidades.ordenes.push({
      id: "ord-" + nro, nroCorrelativo: nro, fechaHora: fechaISO, tipo, barrio, franja,
      detalleMateriales, manoObra, materiales, total: manoObra + materiales, personaId,
      estado: "Registrada", quincenaId: q.id, comision: cd.monto, comisionNeta: cd.monto,
      pctAplicado: cd.pct, recargo: esNocturnaODomingo(fechaISO, franja),
      reglasCongeladas: reglasVigentes, archivada: false,
    });
    registrarEvento(estado, comando.id, "Orden N.º " + nro, "—", "Registrada",
      tipo + " en " + barrio + " (" + franja.toLowerCase() + ")");
    return "Orden N.º " + nro + " guardada. Te tocan " + fmt$(cd.monto) + " por esta orden.";
  };
}

export function accionArchivarRegistro(comando, tipoReg, id) {
  return (estado) => {
    const lista = tipoReg === "venta" ? estado.entidades.operaciones : estado.entidades.ordenes;
    const reg = lista.find((x) => x.id === id);
    if (!reg) throw new Error("El registro no existe.");
    reg.archivada = !reg.archivada; /* oculta sin borrar el registro confirmado */
    registrarEvento(estado, comando.id, "Registro N.º " + reg.nroCorrelativo,
      reg.archivada ? "Visible" : "Archivada", reg.archivada ? "Archivada" : "Visible", "Archivo manual");
    return reg.archivada ? "Registro archivado (no se borró)." : "Registro desarchivado.";
  };
}

export function accionAnularRegistro(comando, tipoReg, id) {
  return (estado) => {
    const lista = tipoReg === "venta" ? estado.entidades.operaciones : estado.entidades.ordenes;
    const reg = lista.find((x) => x.id === id);
    if (!reg) throw new Error("El registro no existe.");
    const q = estado.entidades.quincenas.find((x) => x.id === reg.quincenaId);
    if (q && q.estado === "Cerrada")
      throw new Error("Esta quincena ya está cerrada: no se puede anular; registrá un ajuste vinculado.");
    const anterior = reg.estado;
    reg.estado = "Anulada"; reg.comisionNeta = 0;
    registrarEvento(estado, comando.id, "Registro N.º " + reg.nroCorrelativo, anterior, "Anulada", "Anulación del encargado");
    return "Registro N.º " + reg.nroCorrelativo + " anulado.";
  };
}

export function accionDecidirRevision(comando, opId, aprobar) {
  return (estado) => {
    const op = estado.entidades.operaciones.find((x) => x.id === opId);
    if (!op || op.estado !== "En revisión") throw new Error("La operación ya no está En revisión.");
    if (!aprobar) {
      op.estado = "Anulada"; op.comisionNeta = 0;
      registrarEvento(estado, comando.id, "Operación N.º " + op.nroCorrelativo, "En revisión", "Anulada", "Descuento rechazado");
      return "Operación N.º " + op.nroCorrelativo + " rechazada y anulada.";
    }
    const q = estado.entidades.quincenas.find((x) => x.id === op.quincenaId);
    if (q && q.estado === "Cerrada") {
      /* aprobada tarde: la comisión entra como ajuste en la quincena abierta */
      op.estado = "Liquidada";
      const qAbierta = quincenaAbiertaDesde(estado, quincenaActualId());
      estado.entidades.ajustes.push({
        id: uid("aju"), personaId: op.personaId, monto: op.comisionNeta,
        quincenaId: qAbierta.id, operacionId: op.id,
        concepto: "Comisión aprobada tarde de la operación N.º " + op.nroCorrelativo,
        fechaHora: new Date().toISOString(),
      });
      registrarEvento(estado, comando.id, "Operación N.º " + op.nroCorrelativo, "En revisión", "Liquidada",
        "Aprobada con quincena cerrada: ajuste en la siguiente");
      return "Operación aprobada; la comisión entra como ajuste en la quincena abierta.";
    }
    op.estado = "Registrada";
    registrarEvento(estado, comando.id, "Operación N.º " + op.nroCorrelativo, "En revisión", "Registrada", "Descuento aprobado");
    return "Operación N.º " + op.nroCorrelativo + " aprobada. Comisión " + fmt$(op.comisionNeta) + ".";
  };
}

export function accionRegistrarDevolucion(comando, { operacionId, tipo, monto, motivo }) {
  return (estado) => {
    const op = estado.entidades.operaciones.find((x) => x.id === operacionId);
    if (!op) throw new Error("La operación no existe.");
    const saldo = op.total - op.devueltoAcumulado;
    if (monto > saldo) throw new Error("El monto supera el saldo devolvible (" + fmt$(saldo) + ").");
    const comRestada = saldo > 0 ? Math.round(op.comisionNeta * monto / saldo) : 0;
    const q = estado.entidades.quincenas.find((x) => x.id === op.quincenaId);
    const aplicaEn = q && q.estado === "Cerrada"
      ? quincenaAbiertaDesde(estado, quincenaSiguiente(op.quincenaId)).id
      : op.quincenaId;
    const dev = {
      id: uid("dev"), operacionId: op.id, nroCorrelativo: op.nroCorrelativo,
      personaId: op.personaId, tipo, monto, comisionRestada: comRestada,
      motivo: motivo || "Sin motivo", fechaHora: new Date().toISOString(),
      quincenaOperacion: op.quincenaId, aplicaEnQuincena: aplicaEn,
    };
    estado.entidades.devoluciones.push(dev);
    if (q && q.estado === "Cerrada") {
      /* no se reescribe el historial: descuento en la próxima abierta */
      estado.entidades.descuentos.push({
        id: uid("dsc"), personaId: op.personaId, monto: -comRestada,
        quincenaId: aplicaEn, operacionId: op.id, devolucionId: dev.id,
        concepto: "Descuento por devolución de la operación N.º " + op.nroCorrelativo + " (quincena cerrada)",
      });
      registrarEvento(estado, comando.id, "Operación N.º " + op.nroCorrelativo, "Liquidada", "Liquidada",
        "Devolución sobre quincena cerrada: descuento en la siguiente");
      return "Devolución registrada. Descuento de " + fmt$(comRestada) +
        " en la próxima quincena abierta (" + etiquetaQuincena(aplicaEn) + ").";
    }
    const anterior = op.estado;
    op.devueltoAcumulado += monto;
    op.comisionNeta = Math.max(0, op.comisionNeta - comRestada);
    if (tipo === "total" || op.devueltoAcumulado >= op.total) op.estado = "Devuelta";
    registrarEvento(estado, comando.id, "Operación N.º " + op.nroCorrelativo, anterior, op.estado,
      "Devolución " + tipo + " de " + fmt$(monto));
    return "Devolución " + tipo + " registrada; se restaron " + fmt$(comRestada) + " de comisión.";
  };
}

export function accionCrearAjuste(comando, { personaId, monto, concepto }) {
  return (estado) => {
    const q = quincenaAbiertaDesde(estado, quincenaActualId());
    estado.entidades.ajustes.push({
      id: uid("aju"), personaId, monto, quincenaId: q.id, operacionId: null,
      concepto: "Corrección: " + concepto, fechaHora: new Date().toISOString(),
    });
    registrarEvento(estado, comando.id, "Ajuste de " + nombrePersona(estado, personaId), "—", "Registrado", concepto);
    return "Ajuste de " + fmt$(monto) + " creado para " + nombrePersona(estado, personaId) + ".";
  };
}

export function accionCambiarReglas(comando, { reglas, precios }) {
  return (estado) => {
    estado.entidades.reglas = reglas;
    estado.entidades.catalogo.forEach((c) => {
      if (precios[c.id] != null) c.precio = precios[c.id];
    });
    registrarEvento(estado, comando.id, "Reglas de comisión", "v anterior", "v nueva",
      "Afecta solo a operaciones futuras");
    return "Reglas actualizadas. Afecta solo a operaciones futuras.";
  };
}

export function accionDecidirPropuesta(comando, propuestaId, aprobar, actorId) {
  return (estado) => {
    const p = estado.entidades.propuestas.find((x) => x.id === propuestaId);
    if (!p || p.decision !== "Pendiente") throw new Error("La propuesta ya fue decidida.");
    p.decision = aprobar ? "Aprobada" : "Rechazada";
    p.decisorId = actorId;
    if (aprobar && p.aplicar) {
      Object.keys(p.aplicar).forEach((k) => { estado.entidades.reglas[k] = p.aplicar[k]; });
    }
    if (aprobar && p.aplicarAjuste) {
      const qAj = quincenaAbiertaDesde(estado, quincenaActualId());
      estado.entidades.ajustes.push({
        id: uid("aju"), personaId: p.aplicarAjuste.personaId, monto: p.aplicarAjuste.monto,
        quincenaId: qAj.id, operacionId: p.aplicarAjuste.operacionId || null,
        concepto: "Corrección: " + p.aplicarAjuste.concepto,
        fechaHora: new Date().toISOString(),
      });
    }
    registrarEvento(estado, comando.id, "Propuesta v" + p.version, "Pendiente", p.decision, p.cambios);
    return "Propuesta " + p.decision.toLowerCase() + "." +
      (aprobar ? " La nueva regla afecta solo a operaciones futuras." : "");
  };
}

export function accionRegistrarAnticipo(comando, { personaId, monto, fechaISO }) {
  return (estado) => {
    /* Se descuenta en la primera liquidación que se cierra después de su fecha. */
    const q = quincenaAbiertaDesde(estado, quincenaIdDe(fechaISO));
    estado.entidades.anticipos.push({
      id: uid("ant"), personaId, monto, fecha: fechaISO, quincenaId: q.id,
      estado: "Pendiente", aplicadoEnLiquidacion: null,
    });
    registrarEvento(estado, comando.id, "Anticipo de " + nombrePersona(estado, personaId), "—", "Pendiente",
      fmt$(monto) + " · quincena " + q.etiqueta);
    return "Anticipo de " + fmt$(monto) + " registrado para " + nombrePersona(estado, personaId) + ".";
  };
}

export function accionCerrarQuincena(comando, quincenaId, actorId) {
  return (estado) => {
    const q = estado.entidades.quincenas.find((x) => x.id === quincenaId);
    if (!q) throw new Error("La quincena no existe.");
    if (q.estado === "Cerrada") {
      /* cierre repetido: idempotente, los montos no cambian */
      return "Esta quincena ya está cerrada; las liquidaciones quedaron como estaban.";
    }
    const filas = calcularFilasLiquidacion(estado, quincenaId);
    filas.forEach((f) => {
      f.estado = "Pendiente";
      const existente = estado.entidades.liquidaciones.find((l) => l.id === f.id);
      if (existente) Object.assign(existente, f);
      else estado.entidades.liquidaciones.push(f);
    });
    estado.entidades.operaciones.concat(estado.entidades.ordenes).forEach((o) => {
      if (o.quincenaId === quincenaId && o.estado === "Registrada") o.estado = "Liquidada";
    });
    estado.entidades.anticipos.forEach((a) => {
      if (a.quincenaId === quincenaId && a.estado === "Pendiente") {
        a.estado = "Aplicado";
        a.aplicadoEnLiquidacion = "liq-" + quincenaId + "-" + a.personaId;
      }
    });
    q.estado = "Cerrada";
    q.cerradaEn = new Date().toISOString();
    estado.entidades.cierres.push({
      id: uid("cie"), quincenaId, fechaHora: new Date().toISOString(), actorId,
    });
    registrarEvento(estado, comando.id, "Quincena " + q.etiqueta, "Abierta", "Cerrada", "Cierre de quincena");
    const total = filas.reduce((s, f) => s + f.neto, 0);
    return "Quincena " + q.etiqueta + " cerrada. Total a pagar: " + fmt$(total) + ".";
  };
}

export function accionMarcarPagada(comando, liquidacionId) {
  return (estado) => {
    const liq = estado.entidades.liquidaciones.find((l) => l.id === liquidacionId);
    if (!liq) throw new Error("La liquidación no existe.");
    if (liq.estado === "Pagada")
      return "La liquidación de " + nombrePersona(estado, liq.personaId) + " ya estaba pagada.";
    liq.estado = "Pagada";
    registrarEvento(estado, comando.id, "Liquidación de " + nombrePersona(estado, liq.personaId),
      "Pendiente", "Pagada", "Pago registrado");
    return "Liquidación de " + nombrePersona(estado, liq.personaId) +
      " marcada como Pagada (" + fmt$(liq.neto) + ").";
  };
}

export function accionAgregarPersona(comando, { nombre, rol, fechaIngreso }) {
  return (estado) => {
    estado.entidades.personas.push({
      id: uid("per"), nombre, rol, fechaIngreso, archivada: false,
    });
    registrarEvento(estado, comando.id, "Persona " + nombre, "—", "Activa", "Alta de ficha");
    return nombre + " se sumó al equipo.";
  };
}

export function accionArchivarPersona(comando, personaId) {
  return (estado) => {
    const per = estado.entidades.personas.find((x) => x.id === personaId);
    if (!per) throw new Error("La persona no existe.");
    per.archivada = !per.archivada;
    registrarEvento(estado, comando.id, "Persona " + per.nombre,
      per.archivada ? "Activa" : "Archivada", per.archivada ? "Archivada" : "Activa",
      "Archivo sin borrado físico");
    return per.archivada
      ? per.nombre + " archivada (historial conservado)."
      : per.nombre + " desarchivada.";
  };
}
