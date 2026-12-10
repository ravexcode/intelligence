---
name: marketing-copy-integrity
description: Texto de interfaz y copy comercial de Intelligence (P1). Úsala al escribir textos visibles (login, onboarding, estados vacíos, errores, landing, metadatos) para evitar promesas no verificadas y mantener tono de marca.
---

# Integridad del copy

## Reglas

- Solo afirmaciones verificables con lo que el producto hace hoy según el contrato de API. Nada de "100% seguro", "sin errores", "el mejor", "instantáneo", cifras de rendimiento, clientes, certificaciones o integraciones que no existan.
- No prometer funciones de fases futuras (VSCode, métricas) como disponibles.
- Explicar por qué se piden permisos: en `/login`, nombrar los scopes de GitHub que pide la API y para qué se usan, sin minimizarlos.
- Errores: dicen qué pasó y qué hacer, sin culpar al usuario, sin jerga interna, sin trazas ni URLs internas.
- Vacíos: una frase directa y una acción. Ej.: "Aún no hay issues en este proyecto." + "Crear issue".
- Botones con verbo y objeto: "Crear proyecto", "Aprobar merge". Nunca "OK" o "Enviar" a secas.

## Tono

Quiet y Engineered: frases cortas, precisas, sin exclamaciones, sin emojis, sin superlativos. Español neutro. Tutea al usuario de forma consistente.

## Revisión

Antes de terminar, lista cada afirmación de producto del texto nuevo y confirma que el código o la API la respalda. Si no, reescríbela o quítala.
