/**
 * agentClient.js — cliente de chat con un agente de IA, sobre `@dotrino/remote-agent`.
 *
 * Envuelve `RemoteAgentClient` (que hace handshake E2E + transporte por el proxy) y
 * expone la semántica de chat: `sendMsg(text)` y callbacks `onToken`/`onTool`/`onDone`/
 * `onError`. Los payloads de dominio son los del protocolo `ia.*` (ver PLAN.md §6):
 *   cliente → agente: { type:'msg', text, ... }
 *   agente → cliente: { type:'tok'|'tool'|'done'|'error', ... }
 */
import { RemoteAgentClient } from '@dotrino/remote-agent/client'

/**
 * Lo que manda el agente dentro de la sesión.
 * @typedef {object} AgentReply
 * @property {string} [type]  `tok`, `tool`, `done` o `error`.
 * @property {string} [text]
 * @property {boolean} [final]
 * @property {number} [seq]
 * @property {string | null} [sessionId]
 * @property {number} [tokens]
 * @property {string} [message]
 * @property {string} [error]
 */

export class IaAgentClient {
  /**
   * @param {import('@dotrino/remote-agent/client').ClientLink} link  el enlace de este dispositivo.
   * @param {object} [opts]
   * @param {string} [opts.agentPubkey]  dirección (pubkey) del agente.
   * @param {string} [opts.proxyUrl]     proxio a usar en vez del que trae el enlace.
   */
  constructor (link, { agentPubkey, proxyUrl } = {}) {
    this.rc = new RemoteAgentClient(link, { agentPubkey, proxyUrl })
    this.agentPubkey = agentPubkey
    /** @type {(text: string, final?: boolean, seq?: number) => void} */
    this.onToken = () => {}
    /** @type {(reply: AgentReply) => void} */
    this.onTool = () => {}
    /** @type {(reply: AgentReply) => void} */
    this.onDone = () => {}
    /** @type {(error: Error) => void} */
    this.onError = () => {}
  }

  /**
   * Saluda al agente y abre la sesión.
   * @returns {Promise<this>}
   */
  async connect () {
    await this.rc.connect()
    this.rc.on('message', (payload) => {
      if (!payload || typeof payload !== 'object') return
      const p = /** @type {AgentReply} */ (payload)
      if (p.type === 'tok') this.onToken(/** @type {string} */ (p.text), p.final, p.seq)
      else if (p.type === 'tool') this.onTool(p)
      else if (p.type === 'done') this.onDone(p)
      else if (p.type === 'error') this.onError(new Error(p.message || p.error || 'agent error'))
    })
    this.rc.on('error', (e) => this.onError(e))
    return this
  }

  /**
   * @param {string} text
   * @param {Record<string, unknown>} [opts]  campos que viajan junto al texto.
   * @returns {Promise<void>}
   */
  sendMsg (text, opts = {}) { return this.rc.send({ type: 'msg', text, ...opts }) }

  /**
   * @param {string} toolCallId
   * @param {boolean} ok
   * @returns {Promise<void>}
   */
  approve (toolCallId, ok) { return this.rc.send({ type: 'tool.approve', id: toolCallId, ok }) }

  /** @returns {Promise<boolean>} si el agente contesta. */
  ping () { return this.rc.ping() }

  /** @returns {Promise<void>} */
  close () { return this.rc.close() }
}

export default { IaAgentClient }
