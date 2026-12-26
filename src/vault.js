/**
 * vault.js — el enlace de este dispositivo al vault vive en el PILAR de
 * identidad (`@dotrino/identity`, iframe id.dotrino.com), el MISMO que usa
 * `profile.dotrino.com/#vault` para emparejar. La terminal ya NO mantiene un
 * enrolamiento propio en localStorage (el viejo `vaultLink.js`): un solo
 * emparejamiento sirve para todo el ecosistema.
 *
 * La sub-clave del dispositivo es la propia identidad del navegador (P), con
 * cert `P ← maestra` emitido al emparejar. Firmar = `id.signData` (dentro del
 * iframe; la privada nunca sale). El agente verifica la cadena con
 * `verifyChain` + scope `vault:sign`, exactamente igual que antes.
 */
import { Identity } from '@dotrino/identity'
import { linkFromIdentity } from '@dotrino/remote-agent/browser-link'

/** @typedef {import('@dotrino/remote-agent/browser-link').BrowserLink} BrowserLink */
/** @typedef {import('@dotrino/identity').CapabilityCert} CapabilityCert */
/**
 * El enlace de un dispositivo que es su propia bóveda.
 * @typedef {object} SelfLink
 * @property {'self'} mode
 * @property {Identity} id
 * @property {string} iss
 * @property {string} proxy
 * @property {CapabilityCert} [_selfCert]  el último papel emitido.
 * @property {() => Promise<CapabilityCert>} getSelfCert
 * @property {CapabilityCert | null} cert
 */

/** @type {Identity | null} */
let _id = null

/**
 * La identidad de este navegador, conectada una sola vez.
 * @returns {Promise<Identity>}
 */
export async function identity () {
  if (!_id) _id = await Identity.connect()
  return _id
}

// --- Modo de la terminal (selección de vista, no una preferencia persistente) ---
// 'self' = este dispositivo es su propia bóveda (@dotrino/vault); ausente = vault externo.
// Va en sessionStorage (CONVENCIONES §4: la vista activa sobrevive a un refresco pero al
// ABRIR la app de cero vuelve al inicio) → así al entrar sin nada elegido se muestran de
// nuevo las tarjetas de elección (bóveda local vs externa), no se queda pegado en 'self'.
const LS_MODE = 'dotrino-ia:mode'
/** @returns {boolean} */
export function selfModeEnabled () {
  try { return sessionStorage.getItem(LS_MODE) === 'self' } catch { return false }
}
/**
 * @param {boolean} on
 * @returns {void}
 */
export function setSelfMode (on) {
  try { on ? sessionStorage.setItem(LS_MODE, 'self') : sessionStorage.removeItem(LS_MODE) } catch {}
}

/**
 * Estado del enlace de ESTE dispositivo:
 * { paired:false } o { paired:true, id, cert, iss, proxy, deviceId, scope }.
 * @returns {Promise<BrowserLink>}
 */
export async function getLink () {
  return linkFromIdentity(await identity())
}

/**
 * Desvincula este dispositivo (borra sub-clave + cert en el iframe de identidad).
 * @returns {Promise<unknown>}
 */
export async function unpair () {
  const id = await identity()
  return id.unpairDevice()
}

/**
 * Enlace STANDALONE: este dispositivo (su identidad de navegador P) ES su propio
 * vault. No hay vault externo ni cert de dispositivo `P ← M`; en su lugar se usa un
 * self-cert `P ← P` (refrescado bajo demanda por el agente). La maestra pineada que
 * verifica el agente es la propia P. Ver @dotrino/vault (startDeviceVault).
 * @returns {Promise<SelfLink | { mode: 'self', id: Identity, paired: false }>}  `paired: false` si el
 *   navegador todavía no tiene identidad.
 */
export async function getSelfLink () {
  const id = await identity()
  const iss = id.me?.publickey
  if (!iss) return { mode: 'self', id, paired: false }
  /** @type {SelfLink} */
  const link = {
    mode: 'self',
    id,
    iss,
    proxy: 'wss://proxy.dotrino.com',
    // Self-cert perezoso (lo provee @dotrino/vault#startDeviceVault). Si todavía no se
    // levantó el daemon, se genera uno fresco aquí vía signDelegation.
    async getSelfCert () {
      if (this._selfCert && this._selfCert.exp > Date.now() + 60_000) return this._selfCert
      const { cert } = await id.signDelegation(iss, 'vault:sign', { ttlMs: 24 * 60 * 60 * 1000 })
      this._selfCert = cert
      return cert
    },
    // `cert` se resuelve bajo demanda (lo usa AgentClient como fallback).
    get cert () { return this._selfCert || null }
  }
  return link
}
