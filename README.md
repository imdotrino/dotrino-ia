# Dotrino IA — ia.dotrino.com

> ⚠️ **RETIRADA el 2026-10-07.** La reemplaza [`dotrino-terminal`](https://github.com/imdotrino/dotrino-terminal)
> (`terminal.dotrino.com`): consolas, agentes de IA y versión nativa, todo en una.

## Qué hace hoy

`ia.dotrino.com` muestra solo el aviso de retirada, en español e inglés, con el enlace a
Terminal. `index.html` carga `src/retired.js` y nada más: la barra del ecosistema, el aviso y
la baja del service worker viejo, para que nadie se quede con la app anterior cacheada.

El resto se conserva como historial y no se publica ni recibe versiones:

| Carpeta | Qué era |
|---|---|
| `src/main.js`, `src/agentClient.js`, `src/vault.js` | la app: chat con los asistentes de IA (Claude) que corren en tu computadora. No entra en el build |
| `agent/` | `@dotrino/ia-agent`, el agente que se instalaba en esa computadora. Ver [`agent/README.md`](./agent/README.md) |
| `container/` | cómo correr el agente aislado, con Podman o Docker |
| `PLAN.md`, `CHECKLIST.md` | el diseño y el avance hasta que se retiró |

## Desarrollo

Vite, sin framework. JavaScript con tipos en JSDoc y `strict`; `src/deps.d.ts` y
`agent/types/deps.d.ts` declaran lo que los pilares no traen tipado.

```sh
npm ci
npm run dev          # http://localhost:3400
npm run type-check
npm run build        # → dist/

cd agent
npm ci
npm run type-check
npm test
```

## Despliegue

Lo hace la forja (`dotrino-forge`) con cada push a `main`: corre la orden `dotrino.build` de
`package.json` (`type-check` de la app y del agente, y el build) y publica `dist/` en
`https://ia.dotrino.com/`. No hay workflow de GitHub.

## Licencia

MIT — © Dotrino
