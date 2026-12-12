# Plan del sitio público

Fuente: "Intelligence · Specs Front" e "Intelligence · Specs Back", 10 de diciembre de 2026. Reglas de alcance y contenido: `AGENTS.md`.

## Hecho

- Rutas `/`, `/producto`, `/roadmap`, `/acceso-anticipado`, `/privacidad`, `/terminos` y 404.
- Una sola llamada a la acción: registrar interés.
- Formulario que envía solo el correo a la API, con errores propios, conservación de lo escrito y sin doble envío.
- Título y descripción por página, escritos en un HTML por ruta durante el build.
- Pruebas de contenido (sin fechas ni precios), accesibilidad, formulario y filtración.
- Lint con Biome (`bun run lint`) en CI.
- Regresión visual con Playwright: una captura por página en escritorio y móvil (`test/e2e/__screenshots__`). Tras un cambio visual intencional: `bun run test:visual:update` y revisar las imágenes.

## Contrato provisional del formulario

`POST {VITE_API_URL}/{VITE_INTEREST_PATH}` con `{ "email": "..." }`. Es una propuesta: el backend aún no define la ruta. `2xx` confirma, `400` y `422` marcan el correo, `429` pide esperar, y el resto muestra un error general. La protección contra spam corresponde al backend.

## Pendientes

| Falta | Qué bloquea | Quién |
|---|---|---|
| Ruta y destino del registro de interés | Abrir el formulario | Backend |
| Responsable, conservación y medio para ejercer derechos sobre los datos | Completar `/privacidad`. Debe estar antes de abrir el formulario | Owner |
| Orden de construcción | `/roadmap` usa el orden en que la spec presenta las partes | Owner |
| Dominio | URL canónica e imagen para redes | Owner |
| Poppins o Inter en titulares, y familia mono | Nada: el sitio usa Inter y JetBrains Mono | Marca |
| Producto web en la misma app o separado | Dónde continúa el prototipo de `feat/phases-2-4` | Owner |
