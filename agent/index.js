/**
 * @dotrino/ia-agent — agente de Dotrino IA (Node).
 *
 * Expone tus CLIs de IA (Claude, OpenCode…) al chat remoto, sobre
 * `@dotrino/remote-agent` (handshake E2E, emparejamiento con vault, revocación).
 *
 * F2: driver Claude con STREAMING real (stream-json). Los tokens del modelo se
 * reenvían al cliente como mensajes `ia.tok` (batcheados ~60 ms para no saturar el
 * proxy) y el cierre como `ia.done`. F4: driver OpenCode.
 *
 * Configuración (env):
 *   IA_CWD         directorio donde opera Claude (default: el cwd al lanzar).
 *   CLAUDE_BIN     binario (default 'claude').
 *   CLAUDE_FLAGS   flags extra, ej. '--dangerously-skip-permissions' (modo yolo).
 *   CLAUDE_TIMEOUT segundos, 0 = sin límite.
 */
import { startRemoteAgent } from '@dotrino/remote-agent/agent'
import { ClaudeDriver } from './drivers/claude.js'

const CWD = process.env.IA_CWD || process.cwd()
const CLAUDE_BIN = process.env.CLAUDE_BIN || 'claude'
const CLAUDE_FLAGS = (process.env.CLAUDE_FLAGS || '').split(/\s+/).filter(Boolean)
const CLAUDE_TIMEOUT = Number(process.env.CLAUDE_TIMEOUT || 0) * 1000

/**
 * Lo que manda la app dentro de la sesión cifrada.
 * @typedef {{ type?: unknown, text?: unknown }} ClientMessage
 */

/**
 * Arranca el agente: una sesión de Claude por cada chat que se abra.
 * @param {object} [opts]
 * @param {string} [opts.proxyUrl]   proxio a usar (por defecto, el del enlace).
 * @param {string} [opts.dir]        carpeta de datos de esta instancia (su enlace).
 * @param {DotrinoDeviceLink} [opts.link]  enlace ya cargado (solo pruebas).
 * @param {object} [opts.client]     transporte ya conectado (solo pruebas).
 * @param {boolean} [opts.quiet]     sin logs.
 * @param {(who: import('@dotrino/remote-agent/agent').AgentIdentity) => void} [opts.onReady]  listo y escuchando.
 * @param {() => void} [opts.onRevoked]  la bóveda retiró esta máquina.
 * @returns {Promise<import('@dotrino/remote-agent/agent').RemoteAgent>}
 */
export async function startIaAgent (opts = {}) {
  return startRemoteAgent({
    label: 'ia-agent',
    proxyUrl: opts.proxyUrl,
    dir: opts.dir,
    link: opts.link,        // solo pruebas: enlace y transporte de mentira
    client: opts.client,
    quiet: opts.quiet,
    onReady: opts.onReady,
    onRevoked: opts.onRevoked,
    onSession (session) {
      // Un driver por sesión: cada chat abre su propio hilo de Claude con su contexto.
      const driver = new ClaudeDriver({ cwd: CWD, bin: CLAUDE_BIN, flags: CLAUDE_FLAGS, timeoutMs: CLAUDE_TIMEOUT })
      session.on('message', async (payload) => {
        const msg = /** @type {ClientMessage | null | undefined} */ (payload)
        if (msg?.type !== 'msg' || typeof msg.text !== 'string') return

        // Batch de tokens (~60 ms): el rate-limit del proxy es discreto; sin batch,
        // una ráfaga de deltas saturaría. Flush al final siempre.
        let buf = ''
        /** @type {ReturnType<typeof setTimeout> | null} */
        let timer = null
        let streamed = false
        const flush = () => { timer = null; if (buf) { const t = buf; buf = ''; session.send({ type: 'tok', text: t }).catch(() => {}) } }

        try {
          const r = await driver.send(msg.text, {
            onToken: (tok) => {
              streamed = true
              buf += tok
              if (!timer) timer = setTimeout(flush, 60)
            }
          })
          if (timer) { clearTimeout(timer); timer = null }
          if (buf) { const t = buf; buf = ''; await session.send({ type: 'tok', text: t }) }
          // Si no llegó ningún token (el driver cayó a la respuesta completa), el texto va en
          // el `done`: si no, la respuesta se perdía y el chat se quedaba sin contestar.
          await session.send({ type: 'done', sessionId: r.sessionId, tokens: r.tokens, ...(streamed ? {} : { text: r.text }) })
        } catch (e) {
          if (timer) clearTimeout(timer)
          await session.send({ type: 'error', message: /** @type {Error} */ (e).message }).catch(() => {})
        }
      })
    }
  })
}

export default { startIaAgent }
