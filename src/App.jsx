import { useEffect, useRef, useState } from "react";
import {
  cargarEstado, ejecutarComando, etiquetaQuincena, nombrePersona,
  quincenaActualId,
} from "./domain/dominio.js";
import { VistaInicio, VistaPanel } from "./views/InicioPanel.jsx";
import { VistaOrden, VistaVenta } from "./views/VentaOrden.jsx";
import { VistaDevoluciones, VistaOperaciones } from "./views/OperacionesDevoluciones.jsx";
import {
  VistaAnticipos, VistaLiquidaciones, VistaReglas,
} from "./views/ReglasAnticiposLiquidaciones.jsx";
import { VistaDatos, VistaEquipo, VistaMetricas } from "./views/MetricasEquipoDatos.jsx";

const PESTANAS = [
  ["panel", "Panel", null],
  ["venta", "Nueva operación", ["vendedor", "encargado"]],
  ["orden", "Orden a domicilio", ["tecnico", "encargado"]],
  ["operaciones", "Mis operaciones", null],
  ["devoluciones", "Devoluciones", ["encargado"]],
  ["reglas", "Reglas", ["encargado"]],
  ["anticipos", "Anticipos", ["encargado"]],
  ["liquidaciones", "Liquidaciones", ["encargado"]],
  ["metricas", "Métricas", null],
  ["equipo", "Equipo", ["encargado"]],
  ["datos", "Datos y respaldo", ["encargado"]],
];
const ROL_NOMBRE = {
  vendedor: "Vendedor de mostrador",
  tecnico: "Técnico a domicilio",
  encargado: "Encargado",
};

export default function App() {
  const [carga, setCarga] = useState(() => cargarEstado());
  const [estado, setEstado] = useState(carga.estado);
  const [rol, setRol] = useState(null);
  const [personaId, setPersonaId] = useState(null);
  const [vista, setVista] = useState("panel");
  const [mensaje, setMensaje] = useState(null);
  const [toast, setToast] = useState(null);
  const [borradorPendiente, setBorradorPendiente] = useState(null);
  const [simularFallo, setSimularFallo] = useState(false);
  const [revisionFormulario, setRevisionFormulario] = useState(carga.estado.revision);
  const toastTimer = useRef(null);

  useEffect(() => { window.scrollTo(0, 0); }, [vista, rol]);

  function mostrarToast(texto) {
    setToast(texto);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 4200);
  }
  function mostrarMensaje(tipo, texto) {
    setMensaje({ tipo, texto });
  }
  function irA(nuevaVista) {
    setRevisionFormulario(estado.revision);
    setVista(nuevaVista);
  }
  function entrar(nuevoRol) {
    const candidatas = estado.entidades.personas
      .filter((p) => p.rol === nuevoRol && !p.archivada);
    setRol(nuevoRol);
    setPersonaId(candidatas[0]?.id || null);
    setRevisionFormulario(estado.revision);
    setVista(nuevoRol === "vendedor" ? "venta" : nuevoRol === "tecnico" ? "orden" : "panel");
  }
  /* Ejecuta un comando contra el estado actual. Solo muestra éxito después
     de persistir; si el guardado falla, conserva estado y borrador. */
  function ejecutar(comando, aplicar, opciones = {}) {
    const r = ejecutarComando(estado, comando, aplicar, {
      simularFallo: opciones.simularFallo ?? simularFallo,
    });
    if (r.ok) {
      setEstado(r.nuevoEstado);
      setRevisionFormulario(r.nuevoEstado.revision);
      setBorradorPendiente(null);
      setMensaje(null);
      mostrarToast(r.resultado);
    } else {
      if (r.falloGuardado) setBorradorPendiente(r.borrador);
      if (r.conflictoRevision) setRevisionFormulario(estado.revision);
      mostrarMensaje("error", r.error);
    }
    return r;
  }
  function reintentarGuardado() {
    const b = borradorPendiente;
    if (!b) return;
    setSimularFallo(false);
    ejecutar(b.comando, b.aplicar, { simularFallo: false });
  }
  function reemplazarEstado(nuevo, { limpiarErrorCarga = false } = {}) {
    setEstado(nuevo);
    setRevisionFormulario(nuevo.revision);
    setBorradorPendiente(null);
    if (limpiarErrorCarga) setCarga({ estado: nuevo, errorCarga: null, copiaCruda: null });
  }

  const ctx = {
    estado, rol, personaId, vista, revisionFormulario, simularFallo,
    errorCarga: carga.errorCarga, copiaCruda: carga.copiaCruda,
    entrar, irA, ejecutar, mostrarMensaje, mostrarToast, reemplazarEstado,
    setSimularFallo: (v) => {
      setSimularFallo(v);
      mostrarToast(v
        ? "Fallo de guardado simulado: el próximo guardado va a fallar."
        : "Simulación de fallo desactivada.");
    },
  };

  if (!rol) {
    return (
      <>
        <VistaInicio ctx={ctx} />
        {toast && <div className="toast" role="status">{toast}</div>}
      </>
    );
  }

  const delRol = estado.entidades.personas.filter((p) => p.rol === rol && !p.archivada);
  const enRevision = estado.entidades.operaciones
    .filter((o) => o.estado === "En revisión").length;
  const vistas = {
    panel: <VistaPanel ctx={ctx} />,
    venta: <VistaVenta ctx={ctx} />,
    orden: <VistaOrden ctx={ctx} />,
    operaciones: <VistaOperaciones ctx={ctx} />,
    devoluciones: <VistaDevoluciones ctx={ctx} />,
    reglas: <VistaReglas ctx={ctx} />,
    anticipos: <VistaAnticipos ctx={ctx} />,
    liquidaciones: <VistaLiquidaciones ctx={ctx} />,
    metricas: <VistaMetricas ctx={ctx} />,
    equipo: <VistaEquipo ctx={ctx} />,
    datos: <VistaDatos ctx={ctx} />,
  };

  return (
    <>
      <header className="app">
        <div className="wrap pt-[14px] pb-3">
          <div className="flex flex-wrap gap-x-4 gap-y-[10px] items-center justify-between">
            <div className="cond font-bold text-[1.65rem] uppercase leading-none">
              La <span className="text-bronce">Cerrajería</span>
              <small className="block font-sans text-[.78rem] font-semibold text-[#B9C0C7] normal-case tracking-normal mt-[3px]">
                Ventas y comisiones · quincena {etiquetaQuincena(quincenaActualId())}
              </small>
            </div>
            <div className="flex gap-2 items-center flex-wrap">
              <span className="bg-[rgba(201,162,39,.2)] border border-bronce text-[#F3D97B] font-extrabold rounded-full px-[13px] py-[7px] text-[.9rem]">
                {ROL_NOMBRE[rol]}
              </span>
              {delRol.length > 1 ? (
                <>
                  <label className="sr-only" htmlFor="sel-persona">Persona</label>
                  <select id="sel-persona" aria-label="Persona"
                    className="w-auto min-h-[40px] bg-white"
                    value={personaId || ""}
                    onChange={(e) => setPersonaId(e.target.value)}>
                    {delRol.map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}
                  </select>
                </>
              ) : (
                <span className="font-extrabold">{nombrePersona(estado, personaId)}</span>
              )}
              <button type="button" className="btn btn-suave btn-chico"
                onClick={() => { setRol(null); setPersonaId(null); setMensaje(null); }}>
                Cambiar rol
              </button>
            </div>
          </div>
          <nav className="tabs" aria-label="Secciones">
            {PESTANAS.filter((t) => !t[2] || t[2].includes(rol)).map(([id, etiqueta]) => (
              <button key={id} type="button"
                className={vista === id ? "activa" : ""}
                aria-current={vista === id ? "page" : undefined}
                onClick={() => irA(id)}>
                {etiqueta}
                {id === "operaciones" && enRevision > 0 && rol === "encargado" && (
                  <span className="badge">{enRevision}</span>
                )}
              </button>
            ))}
          </nav>
        </div>
      </header>
      <main>
        <div className="wrap pt-[22px]">
          {mensaje && (
            <div className={"msg msg-" + mensaje.tipo} role="status">{mensaje.texto}</div>
          )}
          {borradorPendiente && (
            <div className="msg msg-error">
              <b>Borrador sin guardar.</b> El comando «{borradorPendiente.comando.id}» quedó
              listo para reintentar con el mismo id.{" "}
              <button type="button" className="btn btn-oro btn-chico" onClick={reintentarGuardado}>
                Reintentar guardado
              </button>
            </div>
          )}
          {vistas[vista] || vistas.panel}
        </div>
      </main>
      {toast && <div className="toast" role="status">{toast}</div>}
    </>
  );
}
