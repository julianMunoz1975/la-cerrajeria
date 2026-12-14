import { etiquetaQuincena } from "../domain/dominio.js";

const CLASE_PILL = {
  Registrada: "pill-verde", "En revisión": "pill-ambar", Anulada: "pill-rojo",
  Devuelta: "pill-rojo", Liquidada: "pill-azul", Abierta: "pill-verde",
  Cerrada: "pill-metal", Pendiente: "pill-ambar", Pagada: "pill-verde",
  Aplicado: "pill-verde", Rechazado: "pill-rojo", Rechazada: "pill-rojo",
  Aprobada: "pill-verde", Anulado: "pill-gris", Archivada: "pill-gris",
  Pasa: "pill-verde", Falla: "pill-rojo",
};

/* Estado siempre con color + texto. */
export function Pill({ estado }) {
  return <span className={"pill " + (CLASE_PILL[estado] || "pill-gris")}>{estado}</span>;
}

export function Kpi({ etiqueta, clase = "", valor, pie }) {
  return (
    <div className={"kpi " + clase}>
      <div className="et">{etiqueta}</div>
      <div className="val">{valor}</div>
      <div className="pie">{pie}</div>
    </div>
  );
}

export function Vacio({ titulo, children }) {
  return (
    <div className="vacio">
      <b>{titulo}</b>
      {children}
    </div>
  );
}

export function Fila({ children, monto, montoClase = "", total = false }) {
  return (
    <div className={"fila" + (total ? " fila-total" : "")}>
      <div>{children}</div>
      {monto != null && <div className={"monto monto-grande " + montoClase}>{monto}</div>}
    </div>
  );
}

export function SelectorQuincena({ estado, valor, onChange, id }) {
  return (
    <select id={id} aria-label="Quincena" value={valor} onChange={(e) => onChange(e.target.value)}>
      {estado.entidades.quincenas.slice().reverse().map((q) => (
        <option key={q.id} value={q.id}>
          {q.etiqueta} — {q.estado}
        </option>
      ))}
    </select>
  );
}

export function descargar(nombre, contenido, tipo = "application/json") {
  const blob = new Blob([contenido], { type: tipo });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = nombre;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

export { etiquetaQuincena };
