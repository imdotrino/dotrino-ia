/**
 * update.js — este agente SE ACTUALIZA SOLO (CONVENCIONES §15, dueño 2026-10-08).
 *
 * Lo que mira, verifica e instala es `@dotrino/update/npm`; a quién se pregunta y a quién se
 * avisa es `@dotrino/vault/service`. Aquí solo se juntan las dos piezas con dónde vive el
 * enlace de este agente.
 *
 * Los dos ajustes son de CADA agente (`dotrino-ia-agent update --approval|--notify`), no de
 * la bóveda: por defecto se actualiza sin preguntar y avisa de que lo hizo.
 */
import { watchSelfUpdateNpm } from '@dotrino/update/npm'
import { vaultUpdateHooks } from '@dotrino/vault/service'
import { loadLink } from '@dotrino/remote-agent/link'

export const PKG = '@dotrino/ia-agent'
export const REPO = 'imdotrino/dotrino-ia'
/**
 * El tag de la release de una versión. Este repo también lleva la página: las releases del
 * agente van con prefijo.
 * @param {string} version
 * @returns {string}
 */
export const releaseTag = (version) => `agent-v${version}`

/**
 * @param {string} code
 * @param {string} message
 */
const fail = (code, message) => Object.assign(new Error(message), { code })

/**
 * Lo que este agente le dice a SU bóveda sobre actualizarse: los tres ganchos de
 * `vaultUpdateHooks` (`@dotrino/vault/service`), armados EN CADA LLAMADA con el enlace leído
 * del disco. El papel se renueva mientras el agente corre, y el agente puede arrancar sin
 * enlace y enlazarse después: una conexión fijada al arrancar se quedaría vieja.
 *
 * @param {{ dir: string, product?: string, log?: (m: string) => void, load?: typeof loadLink, make?: typeof vaultUpdateHooks }} o
 * @returns {import('@dotrino/vault/service').UpdateHooks}
 */
export function vaultHooks ({ dir, product = PKG, log = console.log, load = loadLink, make = vaultUpdateHooks }) {
  const now = () => {
    const link = load(dir)
    if (!link?.device || !link.cert || !link.iss) return null
    return make({ product, log, proxyUrl: link.proxy || 'wss://proxy.dotrino.com', masterPubkey: link.iss, device: link.device, cert: link.cert })
  }
  return {
    // true = sí · false = no, o pasó el día sin respuesta · lanza = no se pudo preguntar.
    async mayUpdate (u) {
      const h = now()
      // Sin enlace no hay a quién preguntar. No es un «no»: se dice y se reintenta.
      if (!h) throw fail('not-linked', 'this agent is not linked to a vault, so there is nobody to ask')
      return h.mayUpdate(u)
    },
    // Sin enlace no hay bóveda a la que contárselo: no es un fallo que reintentar.
    async onUpdated (u) { await now()?.onUpdated(u) },
    async onNeedsRoot (u) { await now()?.onNeedsRoot(u) }
  }
}

/**
 * Enciende la autoactualización del agente que ya corre.
 *
 * `dir` es la carpeta de datos de ESTA instancia (su enlace y sus ajustes) y `version` la
 * que está en marcha. Lo demás es para las pruebas.
 *
 * @param {{ dir: string, version: string, agent: { close: () => void }, exit?: (code: number) => void, log?: (m: string) => void, watch?: typeof watchSelfUpdateNpm, hooks?: Partial<import('@dotrino/vault/service').UpdateHooks> }} o
 * @returns {() => void} para dejar de mirar
 */
export function startSelfUpdate ({ dir, version, agent, exit = (code) => process.exit(code), log = console.log, watch = watchSelfUpdateNpm, hooks = vaultHooks({ dir, log }) }) {
  const stop = watch({
    pkg: PKG,
    current: version,
    repo: REPO,
    tag: releaseTag,
    dir,
    ...hooks,
    onInstalled: ({ version: v, restart }) => {
      // Sin quien lo levante no se va: irse sería apagarle el servicio al usuario.
      if (!restart) return
      log(`[ia-agent] restarting to run ${v}`)
      agent.close()
      exit(0)
    },
    log
  })
  return () => stop?.()
}

export default { startSelfUpdate, vaultHooks, PKG, REPO, releaseTag }
