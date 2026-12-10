---
name: public-form-engineering
description: Formularios del frontend de Intelligence (P0). Úsala al construir cualquier formulario (crear proyecto, conectar repo, crear issue, decisión de revisión, miembros, servicios) para validación, envío, idempotencia, errores por campo y conservación de lo escrito.
---

# Formularios

## Reglas

- Cada campo usa los componentes `Input`, `Textarea`, `Select`, `Checkbox`, `Switch` de `@/design-system`, con `label` visible asociado (`for`/`id`). Nunca solo placeholder.
- Validación en cliente que refleja el schema zod del backend (`../backend/src/<dominio>/schemas.ts`): mismos límites de longitud, mismos enums. La API sigue validando; el cliente solo adelanta errores.
- Valida al enviar y al salir del campo tras el primer envío. No grites al teclear.
- Error por campo: texto bajo el campo con `id`, el input con `aria-invalid="true"` y `aria-describedby` hacia el error. Resumen de errores con `role="alert"` y foco al primer campo inválido.
- Errores de la API `validation_failed` traen `details: [{ path, issue }]`: mapea `path` al campo exacto. Lo que no mapee va al resumen.

## Envío

- Botón Primary con estado cargando (`aria-busy`, deshabilitado) mientras se envía. Bloquea doble envío.
- Toda creación envía `Idempotency-Key` (lo hace `useMutation` de core; genera una clave por intento y la conserva si el usuario reintenta el mismo intento).
- Nunca reintentar una creación en silencio.
- Ante error: conserva todo lo escrito. Nunca limpies el formulario salvo éxito.
- Ante `401`: conserva el borrador en memoria de la vista (signal del dominio), lleva a login y restaura al volver.
- Éxito: toast breve, cierra o limpia, y el elemento nuevo aparece en la lista sin recargar (inserción optimista tras respuesta o invalidación de la query).

## Destructivas

Toda acción destructiva usa `ConfirmDialog` que explica qué se pierde. El botón de confirmar repite la acción ("Cerrar issue", no "Aceptar").

## Seguridad

- Nunca campos para tokens o credenciales de servicios en el cliente salvo que la API lo pida explícitamente; si los hay, `autocomplete="off"`, nunca se guardan en estado global ni se registran.
- Sin `console.log` de valores de formularios.

## Pruebas

Por formulario: validación por campo, error de API mapeado al campo, conservación de lo escrito tras error, doble envío bloqueado, éxito visible en lista.
