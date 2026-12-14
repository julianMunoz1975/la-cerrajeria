# La Cerrajería — Ventas y comisiones

App web para que un comercio de llaves del centro de Córdoba (Argentina) registre ventas de mostrador y salidas a domicilio, y liquide automáticamente las comisiones de vendedores y técnicos por quincena.

## Previsualización

https://la-cerrajeria.vercel.app

## Cómo correrla

Es una página única (`index.html`) sin paso de compilación:

1. Cloná el repositorio o descargá `index.html`.
2. Abrila en el navegador, o servila con cualquier servidor estático, por ejemplo:

   ```bash
   npx serve .
   ```

3. Al abrirla por primera vez se carga la semilla de datos sintéticos y queda guardada en `localStorage`, en una clave propia de la aplicación. Los datos persisten al recargar.

## Acceso y clave del panel

El rol se elige con un selector en el inicio (Vendedor de mostrador, Técnico a domicilio o Encargado), sin contraseñas.

**Acceso local sin verificación de identidad.** Los perfiles locales no son autenticación ni permisos reales entre dispositivos: es una demo de una sola sesión de edición, con datos sintéticos en este navegador.

Por eso no hay una clave del panel para cambiar: no existe contraseña. Si en el futuro se necesita acceso real, hay que agregar autenticación de verdad antes de cargar datos reales. No prometas exclusión simultánea entre computadoras con `localStorage`.

## Datos sintéticos

- Todos los datos son de ejemplo: personas con alias (Vendedor A, Técnico B), precios y porcentajes del briefing. No hay información personal de terceros ni del negocio real, y no se contacta al cliente.
- Semilla al primer arranque: 6 quincenas, unas 400 operaciones (ventas y órdenes a domicilio), al menos 8 devoluciones (2 sobre quincenas ya cerradas), 3 anticipos, 1 operación En revisión, 6 comandos (5 aplicados y 1 rechazado), propuestas pendiente/rechazada/de ajuste y 1 cierre.
- El estado se guarda como instantánea versionada (`schemaVersion`, `revision`, entidades, eventos y comandos aplicados). La migración v1 → v2 preserva ids y cantidades; una copia desconocida, truncada, con ids duplicados o referencias inexistentes se rechaza sin restauración parcial.
- En la sección **Datos** de la app están el respaldo JSON/CSV, la restauración con confirmación, el modelo con transiciones y las pruebas de dominio ejecutables. Restaurar solo toca la clave de esta app.
- Para volver a la semilla, borrá la clave propia de la app en `localStorage` desde las herramientas del navegador y recargá. Ojo: eso descarta los datos locales cargados en ese navegador.

## Reglas de comisión

- Copias: monto fijo de $500 por copia común o doble paleta, $1.500 por copia de seguridad y $5.000 por codificada de auto.
- Cerraduras, candados y herrajes: 6% sobre el precio cobrado después del descuento.
- Trabajo a domicilio: 25% de la mano de obra, nunca de los materiales. Franja nocturna (21:00 a 7:00) o domingo: 5 puntos más (30%).
- Insumos para cerrajeros: 2% sobre el precio cobrado.
- Descuentos: hasta 10% directo; entre 10% y 15%, la operación queda En revisión hasta que el encargado la apruebe, y mientras tanto su comisión no entra en la liquidación.
- Quincenas del 1 al 15 y del 16 al último día del mes. Una quincena cerrada no se reabre ni admite operaciones nuevas con fecha dentro de ella. Una devolución sobre una operación ya liquidada genera un descuento automático en la próxima quincena abierta de esa persona.
- Anticipos: se descuentan completos en la primera liquidación que se cierra después de su fecha; si el neto no alcanza, la liquidación queda en $0 y el saldo pasa a la quincena siguiente.
- Cambiar un porcentaje en Reglas afecta solo a operaciones registradas desde ese momento; los precios históricos se congelan al confirmar.

Caso resuelto: apertura un domingo con mano de obra de $30.000 y una cerradura de $38.000 suma $68.000 y la comisión es 30% de $30.000, o sea $9.000.

## Identidad visual

Metal gris `#2E3338`, amarillo bronce `#C9A227`, fondo `#F4F1EA`, gris `#7A8288`, verde `#1F6F5C`, rojo `#B23A2E`. Barlow Condensed en títulos y Source Sans 3 en texto. Importes grandes alineados a la derecha, estados con color y texto, usable en un celular de 360 px y con teclado.

## Notas de entrega

- Idioma: español rioplatense.
- Sin servicios externos de cobro, mensajería, mapas ni IA. Los pagos de comisiones se marcan a mano.
- Esta entrega es una página única con `localStorage`; no es un proyecto React + Tailwind de Lovable.
