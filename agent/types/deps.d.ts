// Tipos de los pilares que usa el agente, en las versiones que fija package.json, que no
// publican .d.ts (@dotrino/remote-agent, @dotrino/vault y @dotrino/update). Solo lo que se usa,
// copiado de su JSDoc. Cuando el pilar traiga sus tipos, se borra de aquí.

/** El enlace de un aparato con su bóveda, como lo guarda @dotrino/remote-agent (`link.json`). */
interface DotrinoDeviceLink {
  device: { publickey: string, privateJwk: import('node:crypto').JsonWebKey }
  cert: { seq?: number, exp?: number, scope?: string[] }
  iss: string
  proxy?: string
  label?: string
}

declare module '@dotrino/remote-agent/link' {
  /** null si no existe o no se puede leer. */
  export function loadLink (dir?: string): DotrinoDeviceLink | null
  export function parseQr (text: string): Promise<object>
  export function enroll (args: {
    qr: object
    label?: string
    dir?: string
    onChallenge?: (c: { deviceId: string, code: string }) => void
    timeoutMs?: number
  }): Promise<DotrinoDeviceLink>
}

declare module '@dotrino/remote-agent/instances' {
  export function instancesRoot (kind: string): string
  /** Nombres de las instancias enlazadas (las que tienen `link.json`). */
  export function listInstances (kind: string): string[]
  export function resolveInstance (kind: string, name?: string | null): { name: string, dir: string }
  /** Candado de la instancia; devuelve cómo soltarlo. */
  export function lockInstance (dir: string): () => void
}

declare module '@dotrino/remote-agent/agent' {
  /** Una sesión cifrada con un aparato autorizado. */
  export interface AgentSession {
    /** Lo que manda el cliente, ya descifrado: hay que mirar su forma antes de usarlo. */
    on (ev: 'message', cb: (payload: unknown) => void): AgentSession
    on (ev: 'close', cb: () => void): AgentSession
    send (payload: object): Promise<void>
  }
  export interface AgentIdentity { machine: string, machineId: string, master: string }
  export interface RemoteAgent extends AgentIdentity {
    close (): void
  }
  export interface RemoteAgentOptions {
    label?: string
    proxyUrl?: string
    dir?: string
    link?: DotrinoDeviceLink
    /** Transporte ya conectado (solo pruebas). */
    client?: object
    quiet?: boolean
    onReady?: (who: AgentIdentity) => void
    onRevoked?: () => void
    onSession?: (session: AgentSession) => void
  }
  export function startRemoteAgent (opts?: RemoteAgentOptions): Promise<RemoteAgent>
}

declare module '@dotrino/vault/device-info' {
  export interface DeviceInfo {
    id: string
    vault: string | null
    scope: string[]
    record: number | null
    legacyExpires: number | null
    proxy: string | null
    publickey: string
    [extra: string]: unknown
  }
  export function deviceInfo (link: DotrinoDeviceLink, extra?: Record<string, unknown>): Promise<DeviceInfo>
  export function formatDeviceInfo (info: DeviceInfo): string
}

declare module '@dotrino/vault/service' {
  export interface UpdateNews { version: string, from?: string }
  export interface UpdateHooks {
    mayUpdate: (u: UpdateNews) => Promise<boolean>
    onUpdated: (u: UpdateNews) => Promise<void>
    onNeedsRoot: (u: UpdateNews) => Promise<void>
  }
  export interface UpdateHooksOptions {
    product: string
    log?: (m: string) => void
    proxyUrl?: string
    masterPubkey?: string
    device?: DotrinoDeviceLink['device']
    cert?: DotrinoDeviceLink['cert']
  }
  export function vaultUpdateHooks (o: UpdateHooksOptions): UpdateHooks
}

declare module '@dotrino/update/npm' {
  import type { UpdateHooks } from '@dotrino/vault/service'
  export interface WatchOptions extends Partial<UpdateHooks> {
    pkg: string
    current: string
    repo?: string
    /** El tag de la release de una versión (`agent-v1.2.3`). */
    tag?: (version: string) => string
    dir?: string
    onInstalled?: (r: { version: string, restart: boolean }) => void
    log?: (m: string) => void
  }
  /** Devuelve cómo parar el vigilante. */
  export function watchSelfUpdateNpm (o: WatchOptions): () => void
  export function updatePrefsCommand (args?: string[], opts?: { dir?: string, lang?: string }): {
    handled: boolean
    ok: boolean
    text: string
    prefs?: { approval: boolean, notify: boolean }
  }
  export function updateStatusText (o: { dir?: string, current: string, lang?: string }): string
}
