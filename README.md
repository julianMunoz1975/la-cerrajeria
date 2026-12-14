# La Cerrajería — Ventas y comisiones de llaves

Aplicación web **React + Tailwind CSS** (con Vite) para registrar ventas de
mostrador y salidas a domicilio de un comercio de llaves en el centro de
Córdoba, Argentina, y liquidar las comisiones de vendedores y técnicos por
quincena. Interfaz en español rioplatense.

**Previsualización:** https://la-cerrajeria.vercel.app

## Cómo correr

```bash
npm install
npm run dev       # desarrollo (Vite)
npm run build     # build de producción en dist/
npm run preview   # previsualizar el build
npm test          # pruebas de dominio (Node, sin dependencias extra)
```

Despliegue en Vercel: framework **Vite**, comando de build `npm run build`,
directorio de salida `dist`. Sin variables de entorno ni servicios externos
(sin pagos reales, sin mensajería, mapas ni IA).

## Acceso y cómo cambiar la clave del panel

**Acceso local sin verificación de identidad.** Se entra eligiendo un rol
(Vendedor de mostrador, Técnico a domicilio o Encargado), sin contraseña:
esta demo no tiene clave del panel, así que no hay ninguna clave que
cambiar. Los datos viven en `localStorage` bajo la clave
`llaves-cordoba-v2`; si querés cambiar esa clave de almacenamiento, editá la
constante `LS_KEY` en `src/domain/dominio.js` (la copia anterior queda
intacta bajo la clave vieja). Si el comercio necesita clave por persona o
datos compartidos entre dispositivos, hace falta una versión con servidor y
cuentas.

## Datos sintéticos

En el primer arranque (solo si no existe la clave propia de la app) se siembran
datos de ejemplo: 6 quincenas, unas 400 operaciones (ventas y domicilios),
8 devoluciones (2 sobre quincenas cerradas), 3 anticipos, 1 operación
En revisión, 6 comandos (5 aplicados y 1 rechazado), 3 propuestas (pendiente,
rechazada y de ajuste sin aplicar), 1 cierre y 1 ajuste. Incluye el caso
resuelto del briefing: Técnico A abre una puerta un domingo, mano de obra
$30.000 + cerradura $38.000 = $68.000, comisión 30% de la mano de obra =
$9.000. Ningún dato es de un comercio ni de personas reales.

### Cómo reiniciar los datos de ejemplo

Dos formas, ambas vuelven a sembrar los datos de ejemplo al recargar:

1. Desde la app: Encargado → Datos y respaldo → «Restablecer datos semilla».
2. Borrando el `localStorage`: en el navegador, Herramientas de
   desarrollador → Application (Aplicación) → Local Storage → borrar la
   clave `llaves-cordoba-v2` (o ejecutar
   `localStorage.removeItem('llaves-cordoba-v2')` en la consola) y recargar
   la página. Al no existir la clave propia de la app, el primer arranque
   vuelve a cargar la semilla completa.

## Funcionalidades simuladas

Esta es una demo local con datos sintéticos; no hay servicios externos
conectados. En concreto:

- **Pagos de comisiones: simulados.** No se mueve dinero real ni hay
  pasarela de cobro; cada liquidación se marca «Pagada» a mano desde la
  pantalla Liquidaciones y ese estado queda guardado en `localStorage`.
- **Correos y WhatsApp: no se envían.** No hay mensajería conectada; ningún
  aviso sale de la app. Los estados (En revisión, Devuelta, Liquidada) se
  consultan dentro de la propia interfaz.
- **Mapas e IA: no conectados.** El barrio de cada orden a domicilio es un
  campo de texto/lista, sin geolocalización ni rutas.
- **Roles: simulados.** El selector inicial (Vendedor de mostrador, Técnico
  a domicilio, Encargado) es acceso local sin verificación de identidad, sin
  contraseñas ni permisos reales entre dispositivos.
- **Datos: sintéticos.** Personas (Vendedor A, Técnico B…), precios y
  operaciones son de ejemplo y viven solo en el `localStorage` de este
  navegador; no se sincronizan con ningún servidor.

## Catálogo y precios

- Copia de llave común $3.500 · doble paleta $6.000 · de seguridad $12.000 ·
  codificada de auto $45.000
- Cerradura de embutir para puerta de madera $38.000 · cerradura de seguridad
  multipunto $160.000 · candado de 50 mm $14.000 · cerrojo de sobreponer $27.000
- Insumos para otros cerrajeros (mayorista): llaves vírgenes por caja de 50
  $40.000 · cilindros sueltos $11.000
- Domicilio (mano de obra desde): apertura de puerta $30.000, cambio de
  combinación $25.000, reparación de cerradura $28.000, instalación de
  cerradura o cerrojo $35.000, más los materiales usados

## Reglas de comisión

- Copias: monto fijo por unidad — $500 común y doble paleta, $1.500 de
  seguridad, $5.000 codificada de auto.
- Cerraduras, candados y cerrojos: 6% del precio cobrado (después del descuento).
- Domicilio: 25% de la **mano de obra solamente** (nunca de los materiales);
  nocturno (21:00–7:00) o domingo suma +5 puntos (30%).
- Insumos para otros cerrajeros: 2% del precio cobrado.
- Descuento mayor al 10% y hasta 15%: la operación queda **En revisión** y la
  comisión se devenga al aprobarla; más del 15% se rechaza.
- Importes en pesos enteros, redondeados al peso. Precios y reglas se congelan
  en cada operación al confirmarla: los cambios en Reglas afectan solo a
  operaciones futuras y no tocan quincenas cerradas.

## Quincenas, devoluciones y anticipos

- Quincenas del 1 al 15 y del 16 a fin de mes. «Cerrar quincena» es irreversible:
  genera la liquidación de cada persona, marca las operaciones como Liquidadas
  y descuenta los anticipos pendientes una sola vez. Una quincena cerrada no
  admite operaciones nuevas con fecha dentro de ella ni cambios retroactivos.
  Cada liquidación se marca «Pagada» a mano (sin pagos reales).
- Devolución total o parcial: en quincena abierta resta la comisión en el
  acto; sobre quincena cerrada no reescribe el historial y genera un descuento
  en la próxima quincena abierta. Las correcciones son ajustes vinculados.
- Anticipos: se descuentan una sola vez en la primera liquidación que cierra
  después de su fecha. El neto nunca es negativo: si el anticipo supera la
  comisión, el neto es $0 y el saldo pasa a la quincena siguiente.

## Persistencia y robustez

Snapshot versionada en `localStorage`:
`{ schemaVersion, revision, entidades, eventos, comandosAplicados }`.

- Cada cambio es un comando con id, tipo, entidad, actor, instante, revisión
  esperada y datos. Mismo id y mismos datos = un solo efecto y mismo resultado
  (idempotencia); mismo id con datos distintos se rechaza sin escribir.
- Revisión esperada desactualizada: conflicto explícito, sin escritura y con
  el estado anterior intacto.
- Se guarda primero y recién después se muestra el éxito. Si el guardado
  falla (se puede simular en Datos y respaldo), quedan el estado anterior, el
  formulario y el mismo id de comando para reintentar.
- Copia v1 (`schemaVersion: 1`) se migra a v2 preservando ids y cantidades,
  validando todo antes de reemplazar. Una copia inválida (desconocida,
  truncada, ids duplicados o referencias inexistentes) se rechaza sin
  restauración parcial ni resiembra automática sobre la copia guardada.
- Archivar oculta registros y personas de las listas activas sin borrar
  historial ni liquidaciones. Los totales se derivan siempre de los registros
  de origen (sin contadores independientes); el panel concilia con la suma de
  liquidaciones de la misma quincena.
- `localStorage` no excluye ediciones simultáneas entre computadoras.

En Datos y respaldo se puede descargar la copia JSON, copiarla, descargar CSV
de operaciones, restaurar una copia (con confirmación), ver las pruebas de
dominio, el modelo de entidades y transiciones, comandos y eventos recientes,
y este README dentro de la app.

## Métricas

Facturación por línea, comisión/facturación por línea, ticket promedio de
mostrador y domicilio, órdenes nocturnas/domingo, ranking por persona y
gráfico de las últimas 6 quincenas. Sin denominador se muestra «Sin datos»
(nunca 0% ni promedio $0 engañoso).

## Estructura

```
index.html                  entrada de Vite
vite.config.js              Vite + plugin de React
tailwind.config.js          colores y tipografías de la identidad visual
postcss.config.js           Tailwind + Autoprefixer
src/main.jsx                montaje de React
src/App.jsx                 selector de rol, navegación y ejecución de comandos
src/index.css               Tailwind + clases de componente
src/components/ui.jsx       Pill de estado, KPI, estados vacíos, descargas
src/views/                  Inicio, Panel, Nueva operación, Orden a domicilio,
                            Mis operaciones, Devoluciones, Reglas, Anticipos,
                            Liquidaciones, Métricas, Equipo, Datos y respaldo
src/domain/dominio.js       catálogo, reglas, semilla, comisiones, liquidaciones,
                            snapshot, migración, persistencia y comandos
src/domain/acciones.js      acciones de dominio (un comando por acción)
tests/dominio.test.js       pruebas de dominio con Node
```

Identidad visual: gris metal `#2E3338`, amarillo bronce `#C9A227`, fondo
`#F4F1EA`, gris `#7A8288`, verde `#1F6F5C`, rojo `#B23A2E`; Barlow Condensed
para títulos y Source Sans 3 para texto; importes grandes alineados a la
derecha y estados siempre con color + texto. Usable a 360 px y con teclado.
