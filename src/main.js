/**
 * main.js — PWA de Dotrino IA.
 *
 * Estados (espejo de dotrino-terminal, cambiando consola → chat):
 *   1. choiceScreen  — elegir modo (vault externo / self). Por ahora solo vault externo.
 *   2. iaScreen      — descubre los agentes IA de la cuenta (contestan `kind: 'ia-agent'`)
 *                      y abre un chat con cada uno.
 *   3. chatScreen    — chat con un agente (IaAgentClient sobre @dotrino/remote-agent).
 *
 * El middleware (handshake E2E, emparejamiento, revocación) lo da
 * @dotrino/remote-agent; esta app solo define el dominio (chat) y el renderer.
 */
import '@dotrino/theme/theme.css'
import './style.css'
import { identity, getLink, getSelfLink } from './vault.js'
import { IaAgentClient } from './agentClient.js'
import { listAgentsByLabel, probeAgents } from '@dotrino/remote-agent/discover'

// Lo que contesta el agente de IA cuando se le pregunta qué es (agent/index.js).
// NO es el nombre del acta: ese lo pone el dueño al emparejar.
const AGENT_KIND = 'ia-agent'

import { keyLabel, avatarDataUri } from '@dotrino/identity/capabilities'
import { createVaultReputation } from '@dotrino/reputation'

import '@dotrino/topbar'
import '@dotrino/install'
import '@dotrino/nav'

const I18N = {
  es: {
    app_title: 'IA', tagline: 'Habla con tus agentes de IA que corren en tu PC',
    choose: '¿Cómo quieres conectarte?',
    vault: 'Vault externo', vault_desc: 'Tu identidad vive en otro dispositivo (recomendado).',
    self: 'Este dispositivo como vault', self_desc: 'Tu navegador es su propio vault.',
    soon: 'Próximamente',
    self_soon: 'El modo “este dispositivo como vault” aún no está listo en IA. Usa vault externo por ahora.',
    back: 'Volver',
    link_loading: 'Cargando…', not_linked: 'Sin enlace al vault',
    not_linked_desc: 'Empareja este navegador con tu vault primero.',
    link_expired: 'Tu enlace al vault venció. Vuelve a enlazarlo.',
    pair_here: 'Emparejar en profile.dotrino.com',
    agents_loading: 'Buscando tus agentes…',
    agents_none: 'No hay ninguna máquina con el agente de IA encendido. Si ya lo instalaste, comprueba que esté corriendo y recarga.',
    agents_title: 'Tus agentes', agents_sub: 'Máquinas con el agente IA enrolado a tu vault.',
    setup_title: 'Instala el agente en tu PC',
    setup_body: 'En la máquina donde corren tus proyectos, ejecuta:',
    install_win: 'En Windows (PowerShell):',
    install_alt: 'O, si ya tienes Node 20+:',
    setup_s1: 'Escanea el QR del vault con el agente y tipea el código de emparejamiento.',
    setup_s2: 'El agente aparece aquí automáticamente.',
    machine_checking: 'comprobando…', machine_online: 'en línea', machine_offline: 'desconectado',
    chat_placeholder: 'Escribe un mensaje…', send: 'Enviar', you: 'tú',
    connecting: 'Conectando…', conn_fail: 'No se pudo conectar: ', thinking: 'pensando…',
    disconnected: 'Desconectado', retry: 'Reintentar'
  },
  en: {
    app_title: 'IA', tagline: 'Talk to your AI agents running on your PC',
    choose: 'How do you want to connect?',
    vault: 'External vault', vault_desc: 'Your identity lives on another device (recommended).',
    self: 'This device as vault', self_desc: 'Your browser is its own vault.',
    soon: 'Soon',
    self_soon: '“This device as vault” mode is not ready in IA yet. Use external vault for now.',
    back: 'Back',
    link_loading: 'Loading…', not_linked: 'Not linked to vault',
    not_linked_desc: 'Pair this browser with your vault first.',
    link_expired: 'Your vault link expired. Re-pair it.',
    pair_here: 'Pair at profile.dotrino.com',
    agents_loading: 'Looking for your agents…',
    agents_none: 'No machine has the AI agent running. If you already installed it, check that it is running and reload.',
    agents_title: 'Your agents', agents_sub: 'Machines with the IA agent enrolled to your vault.',
    setup_title: 'Install the agent on your PC',
    setup_body: 'On the machine where your projects run, run:',
    install_win: 'On Windows (PowerShell):',
    install_alt: 'Or, if you already have Node 20+:',
    setup_s1: 'Scan the vault QR with the agent and type the pairing code.',
    setup_s2: 'The agent shows up here automatically.',
    machine_checking: 'checking…', machine_online: 'online', machine_offline: 'offline',
    chat_placeholder: 'Type a message…', send: 'Send', you: 'you',
    connecting: 'Connecting…', conn_fail: 'Could not connect: ', thinking: 'thinking…',
    disconnected: 'Disconnected', retry: 'Retry'
  }
}

// Idioma: clave estándar del ecosistema 'dotrino.lang' (la misma que usa el topbar
// y el resto de apps), con detección por navigator.language como respaldo — así la
// preferencia de idioma viaja entre apps.
/** @typedef {'es' | 'en'} Lang */
/** @typedef {keyof typeof I18N.es} TextKey */
/** @typedef {import('./vault.js').SelfLink | import('@dotrino/remote-agent/browser-link').PairedLink} AppLink */
/** @typedef {import('@dotrino/remote-agent/discover').AgentMember & { deviceId: string }} AgentRow */

/** @type {Lang} */
let lang = (() => { try { const s = localStorage.getItem('dotrino.lang'); if (s === 'en' || s === 'es') return s } catch {} return ((navigator.language || '').slice(0, 2) === 'en') ? 'en' : 'es' })()
/**
 * @param {TextKey} k
 * @param {...string} a  lo que va en {0}, {1}…
 * @returns {string}
 */
const t = (k, ...a) => { /** @type {string} */ let s = I18N[lang][k] ?? k; a.forEach((x, i) => { s = s.replace(`{${i}}`, x) }); return s }

/**
 * @param {string} html  un solo elemento.
 * @returns {HTMLElement}
 */
const el = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return /** @type {HTMLElement} */ (t.content.firstElementChild) }
/**
 * Un elemento que la plantilla de la pantalla siempre trae.
 * @param {ParentNode} root
 * @param {string} selector
 * @returns {HTMLElement}
 */
const find = (root, selector) => /** @type {HTMLElement} */ (root.querySelector(selector))
/** @type {Record<string, string>} */
const ENTITIES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }
/** @param {unknown} s */
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ENTITIES[c])
// Comandos para instalar/correr el agente en la máquina destino. El one-liner curl/irm
// (instalador universal del ecosistema, en install.dotrino.com) baja Node si falta →
// «pega y ya»; npx queda como alternativa si ya lo tienes. Mismo instalador que usa
// dotrino-terminal: solo cambia el paquete.
const AGENT_PKG = '@dotrino/ia-agent'
function installCmds () {
  const sh = `curl -fsSL https://install.dotrino.com/install.sh | sh -s -- ${AGENT_PKG} enroll`
  const ps = `& ([scriptblock]::Create((irm https://install.dotrino.com/install.ps1))) ${AGENT_PKG} enroll`
  return `<pre><code>${esc(sh)}</code></pre>
        <p class="status">${t('install_win')}</p>
        <pre><code>${esc(ps)}</code></pre>
        <p class="status">${t('install_alt')}</p>
        <pre><code>npx ${AGENT_PKG} enroll</code></pre>`
}


const app = /** @type {HTMLElement} */ (document.getElementById('app'))

// --- Topbar: identidad + reputación + idioma ---
async function wireTopbar () {
  const tb = /** @type {import('@dotrino/topbar').DotrinoTopbar} */ (document.getElementById('topbar'))
  try {
    const id = await identity()
    const reputation = createVaultReputation(id)
    tb.identity = id
    tb.reputation = reputation
    tb.setAttribute('lang', lang)
  } catch (_) {}
  tb.addEventListener('dotrino-lang', (e) => {
    lang = e.detail?.lang === 'en' ? 'en' : 'es'
    document.documentElement.lang = lang
    try { localStorage.setItem('dotrino.lang', lang) } catch {}
    render()
  })
}

// --- Pantalla: elección de modo ---
function choiceScreen () {
  app.replaceChildren(el(`
    <section class="card">
      <h1 style="margin:.2em 0">${t('app_title')}</h1>
      <p class="status">${t('tagline')}</p>
      <div style="display:flex;flex-direction:column;gap:10px;margin-top:16px">
        <button class="primary" id="goVault">${t('vault')}<br><span class="hint">${t('vault_desc')}</span></button>
        <button class="link" id="goSelf">${t('self')} — <span class="hint">${t('self_desc')}</span></button>
      </div>
    </section>`))
  find(app, '#goVault').addEventListener('click', () => {
    location.href = 'https://profile.dotrino.com/vault'
  })
  find(app, '#goSelf').addEventListener('click', () => {
    const back = encodeURIComponent(location.origin + location.pathname)
    location.href = `https://profile.dotrino.com/myvault?back=${back}`
  })
}

// --- Pantalla: lista de agentes descubiertos (modo vault externo) ---
/** @param {AppLink} link */
async function iaScreen (link) {
  const node = el(`<section class="card">
    <div id="agents"><span class="status">${t('agents_loading')}</span></div>
    <span class="hint">${t('agents_sub')}</span>
  </section>`)
  app.replaceChildren(node)
  const box = find(node, '#agents')
  try {
    // Se pregunta a los miembros del acta qué son, y salen los que contestan como agente
    // de IA. Uno apagado no contesta y no sale: sin preguntarle no se sabe qué es.
    const members = await listAgentsByLabel(link.id)
    const { WebSocketProxyClient } = await import('@dotrino/proxy-client')
    // Sondeo corto: WebRTC sin apagar (CLAUDE.md, regla dura 2026-12-08), pero sin aceptar
    // canales directos de nadie: solo pregunta y se cierra.
    const probe = new WebSocketProxyClient({ url: link.proxy || 'wss://proxy.dotrino.com', autoReconnect: false, acceptDirectFrom: () => false })
    await probe.connect()
    let found
    try { found = await probeAgents(probe, members.map((m) => m.sub)) } finally { try { probe.close() } catch (_) {} }
    const list = await Promise.all(members.filter((m) => found.get(m.sub)?.kind === AGENT_KIND).map(async (m) => ({
      ...m, deviceId: await keyLabel(m.sub)
    })))
    if (!list.length) {
      box.innerHTML = `<p class="status">${t('agents_none')}</p>
        <div class="setup"><b>${t('setup_title')}</b>
        <p class="status">${t('setup_body')}</p>
        ${installCmds()}
        <p class="status">1 · ${t('setup_s1')}</p>
        <p class="status">2 · ${t('setup_s2')}</p></div>`
      return
    }
    box.innerHTML = `<b>${t('agents_title')}</b><div class="machine-list"></div>`
    const holder = find(box, '.machine-list')
    for (const d of list) {
      const name = d.label ? `${d.label} · ${d.deviceId}` : d.deviceId
      const row = el(`<div class="machine-row" data-sub="${esc(d.sub)}">
        <button class="machine" data-testid="agent-item" title="${esc(d.deviceId)}">
          <span class="mdot"></span>🤖 ${esc(name)}
        </button></div>`)
      find(row, '.machine').addEventListener('click', () => chatScreen(link, d))
      holder.appendChild(row)
    }
  } catch (e) {
    box.innerHTML = `<span class="status">${esc(/** @type {Error} */ (e).message)}</span>`
  }
}

// --- Pantalla: chat con un agente ---
/**
 * @param {AppLink} link
 * @param {AgentRow} agent
 */
async function chatScreen (link, agent) {
  const name = agent.label ? `${agent.label} · ${agent.deviceId}` : agent.deviceId
  const node = el(`<section class="card chat">
    <div class="chat-head">
      <button class="back" id="back" data-testid="chat-back">${t('back')}</button>
      <h2>🤖 ${esc(name)}</h2>
    </div>
    <div class="transcript" id="transcript" data-testid="transcript"></div>
    <div class="composer">
      <textarea id="input" rows="1" placeholder="${esc(t('chat_placeholder'))}" data-testid="composer"></textarea>
      <button class="primary" id="send" data-testid="send">${t('send')}</button>
    </div>
  </section>`)
  app.replaceChildren(node)

  const transcript = find(node, '#transcript')
  const input = /** @type {HTMLTextAreaElement} */ (find(node, '#input'))
  const sendBtn = /** @type {HTMLButtonElement} */ (find(node, '#send'))
  find(node, '#back').addEventListener('click', () => { try { client?.close() } catch {}; iaScreen(link) })

  /**
   * @param {'user' | 'agent'} role
   * @param {string} text
   * @param {{ streaming?: boolean }} [opts]
   */
  const addMsg = (role, text, { streaming } = {}) => {
    const m = el(`<div class="msg ${role} ${streaming ? 'streaming' : ''}">${esc(text)}</div>`)
    transcript.appendChild(m)
    transcript.scrollTop = transcript.scrollHeight
    return m
  }
  /** @param {boolean} on */
  const setThinking = (on) => {
    const old = transcript.querySelector('.typing')
    if (old) old.remove()
    if (on) { const t2 = el(`<div class="typing">${t('thinking')}</div>`); transcript.appendChild(t2); transcript.scrollTop = transcript.scrollHeight }
  }

  /** @type {IaAgentClient | undefined} */
  let client
  /** @type {HTMLElement | null} */
  let currentAgentMsg = null
  try {
    sendBtn.disabled = true; sendBtn.textContent = t('connecting')
    client = new IaAgentClient(link, { agentPubkey: agent.sub, proxyUrl: link.proxy })
    client.onToken = (text) => {
      if (!currentAgentMsg) { setThinking(false); currentAgentMsg = addMsg('agent', '', { streaming: true }) }
      currentAgentMsg.textContent += text
      transcript.scrollTop = transcript.scrollHeight
    }
    client.onDone = (p) => {
      setThinking(false)
      if (currentAgentMsg) { currentAgentMsg.classList.remove('streaming'); currentAgentMsg = null }
      else if (p.text) addMsg('agent', p.text)
    }
    client.onError = (e) => {
      setThinking(false)
      if (currentAgentMsg) { currentAgentMsg.classList.remove('streaming'); currentAgentMsg = null }
      addMsg('agent', '⚠ ' + e.message)
    }
    await client.connect()
    sendBtn.disabled = false; sendBtn.textContent = t('send')
  } catch (e) {
    transcript.replaceChildren(el(`<div class="msg agent">${t('conn_fail')}${esc(/** @type {Error} */ (e).message)}</div>`))
    sendBtn.textContent = t('retry'); sendBtn.disabled = false
    sendBtn.addEventListener('click', () => chatScreen(link, agent))
    return
  }

  const send = async () => {
    const text = input.value.trim()
    if (!text) return
    addMsg('user', text)
    input.value = ''; input.style.height = 'auto'
    setThinking(true); currentAgentMsg = null
    try { await /** @type {IaAgentClient} */ (client).sendMsg(text) } catch (e) { setThinking(false); addMsg('agent', '⚠ ' + /** @type {Error} */ (e).message) }
  }
  sendBtn.addEventListener('click', send)
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send() }
  })
  input.addEventListener('input', () => { input.style.height = 'auto'; input.style.height = Math.min(input.scrollHeight, 140) + 'px' })
  input.focus()
}

// --- Render principal ---
async function render () {
  app.replaceChildren(el(`<section class="card"><span class="status">${t('link_loading')}</span></section>`))
  try {
    const link = await getLink()
    if (link.paired) return iaScreen(link)
    if (link.expired) {
      app.replaceChildren(el(`<section class="card"><b>${t('not_linked')}</b>
        <p class="status">${t('link_expired')}</p>
        <p><a class="primary" style="display:inline-block;text-decoration:none" href="https://profile.dotrino.com/vault" target="_blank" rel="noopener">${t('pair_here')}</a></p></section>`))
      return
    }
    // Sin vault externo: ¿este navegador es su PROPIO vault (self)? Si tiene identidad
    // y hay agentes enrolados a ella, operar en modo self (daemon self-vault del iframe).
    try {
      const selfLink = await getSelfLink()
      if ('iss' in selfLink) { // tiene identidad
        const agents = await listAgentsByLabel(selfLink.id)
        if (agents.length) return iaScreen(selfLink)
      }
    } catch (_) {}
    // No hay nada todavía: elegir cómo conectarse (vault externo / activar self-vault).
    choiceScreen()
  } catch (e) {
    app.replaceChildren(el(`<section class="card"><span class="status">${esc(/** @type {Error} */ (e).message)}</span></section>`))
  }
}

// --- Service worker + botón instalar (§3 CONVENCIONES) ---
async function setupPWA () {
  const btn = document.getElementById('installBtn')
  if (btn) {
    /** @type {BeforeInstallPromptEvent | null | undefined} */
    let deferred
    window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferred = e; btn.hidden = false })
    btn.addEventListener('click', async () => { if (deferred) { await deferred.prompt(); deferred = null; btn.hidden = true } })
    window.addEventListener('appinstalled', () => { btn.hidden = true })
  }
  if ('serviceWorker' in navigator) {
    try {
      const reg = await navigator.serviceWorker.register('./sw.js')
      setInterval(() => reg.update().catch(() => {}), 30 * 60 * 1000)
    } catch (_) {}
  }
}

// --- Boot ---
(async () => {
  try { document.documentElement.lang = lang } catch {}
  await wireTopbar()
  await render()
  setupPWA()
})()
