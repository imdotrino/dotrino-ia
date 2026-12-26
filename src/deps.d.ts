// Tipos de lo que usa la PWA de pilares que no publican .d.ts (@dotrino/remote-agent) y del
// aviso de instalación del navegador, que TypeScript no trae. Solo lo que se usa, copiado de su
// JSDoc. Cuando el pilar traiga sus tipos, se borra de aquí.

declare module '@dotrino/remote-agent/client' {
  /** El enlace de este dispositivo: con una bóveda aparte, o siendo él su propia bóveda (`mode: 'self'`). */
  export interface ClientLink {
    id: import('@dotrino/identity').Identity
    cert: object | null
    iss: string
    proxy?: string
    mode?: string
    getSelfCert?: () => Promise<object>
  }
  export class RemoteAgentClient {
    constructor (link: ClientLink, opts?: { agentPubkey?: string, proxyUrl?: string })
    /** Lo que manda el agente, ya descifrado: hay que mirar su forma antes de usarlo. */
    on (ev: 'message', cb: (payload: unknown) => void): () => void
    on (ev: 'error', cb: (err: Error & { code?: string }) => void): () => void
    connect (): Promise<RemoteAgentClient>
    send (payload: object): Promise<void>
    ping (opts?: { timeoutMs?: number }): Promise<boolean>
    close (): Promise<void>
  }
}

declare module '@dotrino/remote-agent/discover' {
  export interface AgentMember { sub: string, label: string, cn: string | null }
  export function listAgentsByLabel (id: import('@dotrino/identity').Identity, label?: string): Promise<AgentMember[]>
  export function probeAgents (
    client: import('@dotrino/proxy-client').WebSocketProxyClient,
    subs: string[],
    opts?: { timeoutMs?: number }
  ): Promise<Map<string, { kind: string | null }>>
}

declare module '@dotrino/remote-agent/browser-link' {
  export interface PairedLink {
    paired: true
    id: import('@dotrino/identity').Identity
    cert: object
    iss: string
    proxy: string
    deviceId: string
    scope: string[]
  }
  export type BrowserLink =
    | { paired: false, id: import('@dotrino/identity').Identity, expired?: boolean, exp?: number }
    | PairedLink
  export function linkFromIdentity (id: import('@dotrino/identity').Identity): Promise<BrowserLink>
}

/** El aviso de «instalar app» de Chrome y Edge. */
interface BeforeInstallPromptEvent extends Event {
  prompt (): Promise<unknown>
}
interface WindowEventMap {
  beforeinstallprompt: BeforeInstallPromptEvent
}
