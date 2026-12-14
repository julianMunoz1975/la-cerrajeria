# La Cerrajería

App web de ejemplo para un comercio de llaves del centro de Córdoba (Argentina): registra ventas de mostrador y órdenes a domicilio, y liquida las comisiones automáticamente por quincena.

**Acceso local sin verificación de identidad**: el rol se elige en el inicio, sin contraseñas, y los perfiles no son autenticación real. Todo se guarda en `localStorage` (clave `lacerrajeria.v2`) y al abrir por primera vez se cargan datos sintéticos de ejemplo.

## Cómo correrla

No necesita build: es una página estática.

- Opción 1: abrí `index.html` en el navegador.
- Opción 2: `npx serve .` y entrá a la URL que muestra.
- Producción: deploy estático (Vercel u otro) apuntando a la raíz del repo.

## Datos sintéticos

La semilla se carga sola si la clave no existe o es inválida: 6 quincenas, ~400 operaciones, 8 devoluciones (2 sobre quincenas cerradas), 3 anticipos, 1 operación en revisión, 6 comandos (5 aplicados, 1 rechazado), 2 propuestas. Catálogo y reglas de ejemplo (copias con comisión fija de $500 / $1.500 / $5.000, cerraduras 6%, domicilio 25% de la mano de obra +5 puntos de noche o domingo, insumos 2%).

Para reiniciar los datos: consola del navegador → `localStorage.removeItem('lacerrajeria.v2')` y recargar. El snapshot es versionado (`schemaVersion`, `revision`); la migración v1→v2 preserva ids y cantidades, y una copia inválida se rechaza sin restauración parcial.

## Cómo cambiar la clave del panel

La clave de localStorage está en la constante `LS_KEY` al inicio del script dentro de `index.html`. Cambiá esa constante y la app usará otra base de datos (y recargará la semilla).

## Estructura

- `index.html` — app completa (React + Tailwind vía CDN, dominio, persistencia y UI).

## Reglas de comisión (editables dentro de la app)

- Copias: fijo por tipo.
- Cerraduras, candados y herrajes: 6% del precio con descuento.
- Domicilio: 25% de la mano de obra, nunca de los materiales. Nocturna (21:00–7:00) o domingo: +5 puntos.
- Insumos: 2%.
- Descuento hasta 10% libre; entre 10% y 15% queda «En revisión».

## URL de previsualización

https://la-cerrajeria-jumu1.vercel.app
