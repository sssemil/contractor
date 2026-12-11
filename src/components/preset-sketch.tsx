import type { ReactNode } from 'react';
import type { PresetId } from '@/recipe/presets';

const paper = 'var(--sketch-paper)';
const wash = 'var(--sketch-wash)';
const shade = 'var(--sketch-shade)';

function Plate({ width, height, depth = 6, fill = paper }: { width: number; height: number; depth?: number; fill?: string }) {
  return <>
    <path d={`M0 0l${depth} -${depth}h${width}l-${depth} ${depth}Z`} fill={wash} />
    <path d={`M${width} 0l${depth} -${depth}v${height}l-${depth} ${depth}Z`} fill={shade} />
    <rect width={width} height={height} rx="1.5" fill={fill} />
  </>;
}

function BrowserWindow({ width, height, children }: { width: number; height: number; children: ReactNode }) {
  return <>
    <Plate width={width} height={height} />
    <path d={`M0 12H${width}`} />
    {[6, 11, 16].map(x => <circle key={x} cx={x} cy="6" r=".95" fill="currentColor" />)}
    {children}
  </>;
}

function Database({ width, height, label }: { width: number; height: number; label: string }) {
  const ry = 5;
  const textY = Math.round((ry + 3.5 + height / 2) * 10) / 10;
  return <>
    <path d={`M0 0v${height}c0 7 ${width} 7 ${width} 0V0`} fill={wash} />
    <ellipse cx={width / 2} rx={width / 2} ry={ry} fill={paper} />
    <text x={width / 2} y={textY} className="mono">{label}</text>
  </>;
}

function Pill({ width, label }: { width: number; label: string }) {
  return <>
    <rect width={width} height="20" rx="10" fill={paper} />
    <text x={width / 2} y="13.5" className="mono">{label}</text>
  </>;
}

function ProofMark() {
  return <><path d="M0 3 9 0l9 3v7q0 7-9 12Q0 17 0 10Z" fill={wash} /><path d="m5 10 3 3 5-6" /></>;
}

function RustCore({ width, height, crate }: { width: number; height: number; crate: string }) {
  return <>
    {Array.from({ length: Math.floor((width - 5) / 10) }, (_, i) => (
      <path key={i} d={`M${10 * (i + 1)} -6v5m0 ${height + 2}v5`} />
    ))}
    {Array.from({ length: Math.floor((height - 5) / 10) }, (_, i) => (
      <path key={i} d={`M-6 ${10 * (i + 1)}h5m${width + 2} 0h5`} />
    ))}
    <rect width={width} height={height} rx="4" fill={shade} />
    <rect x="4" y="4" width={width - 8} height={height - 8} rx="2" fill={paper} />
    <text x={width / 2} y={height / 2 - 1}>Rust core</text>
    <text x={width / 2} y={height / 2 + 13} className="mono">{crate}</text>
  </>;
}

function WebApp() {
  return <>
    <path d="M169 77h27V45h33m-33 32v30h33" />
    <g transform="translate(34 41)"><BrowserWindow width={132} height={69}>
      <text x="14" y="32" textAnchor="start">Sign in</text>
      <rect x="13" y="39" width="80" height="7" rx="2" fill={wash} />
      <rect x="13" y="52" width="48" height="9" rx="3" fill={shade} />
    </BrowserWindow></g>
    <text x="100" y="132" className="mono">Local web app</text>
    <g transform="translate(229 37)"><Database width={64} height={18} label="Postgres" /></g>
    <g transform="translate(230 96)"><Plate width={62} height={16} depth={5} fill={wash} /></g>
    <g transform="translate(230 89)"><Plate width={62} height={16} depth={5} /></g>
    <text x="261" y="101" className="mono">Redis</text>
  </>;
}

function CloudflareApp() {
  return <>
    <path d="M78 76h36m94 0h17V44h22m-22 32v30h22" />
    <g transform="translate(18 56)"><BrowserWindow width={58} height={38}><text x="29" y="29">Web</text></BrowserWindow></g>
    <g transform="translate(108 43)">
      <path d="M18 51C-5 51-3 27 14 24 16 1 49-5 61 15 75 10 87 16 90 29 110 30 110 51 92 51Z" fill={wash} />
      <text x="54" y="40">Worker</text>
    </g>
    <g transform="translate(249 35)"><Database width={55} height={21} label="D1" /></g>
    <g transform="translate(245 95)"><Pill width={63} label="Email" /></g>
    <text x="161" y="117" className="mono">Cloudflare</text>
  </>;
}

function VpsApp() {
  return <>
    <text x="45" y="55" className="mono">Cloudflare</text>
    <g transform="translate(16 65)"><Pill width={58} label="DNS" /></g>
    <path d="M74 75h35" />
    <g transform="translate(108 22)">
      <Plate width={173} height={111} depth={9} fill={wash} />
      <text x="13" y="20" textAnchor="start">Hetzner VPS</text><path d="M0 28h173" />
      {['HTTPS proxy', 'Node.js app', 'Postgres'].map((label, index) => (
        <g key={label} transform={`translate(12 ${36 + index * 23})`}>
          <rect width="149" height="19" rx="2" fill={paper} /><circle cx="11" cy="9.5" r="2" fill={shade} />
          <text x="23" y="13" className="mono" textAnchor="start">{label}</text><path d="M124 8h12m-12 4h12" />
        </g>
      ))}
    </g>
  </>;
}

function LeanPrototype() {
  return <>
    <path d="M196 46h23m68 0h10v39h-7m-36 11v22h-43m5-4-5 4 5 4" strokeDasharray="3 4" />
    <g transform="translate(31 26)"><BrowserWindow width={159} height={83}>
      <text x="14" y="36" className="mono" textAnchor="start">› pnpm dev</text>
      <path d="M15 47h63m-63 7h45" /><rect x="14" y="64" width="7" height="9" rx="1" fill={shade} />
    </BrowserWindow></g>
    <path d="M31 109h159l16 13H16Z" fill={wash} /><path d="M86 116h39" />
    <g transform="translate(219 36)"><Pill width={68} label="Edit" /></g>
    <g transform="translate(218 75)"><Pill width={72} label="Check" /></g>
    <text x="104" y="142" className="mono">Local workspace</text>
  </>;
}

function KaniMonolith({ workers = false }: { workers?: boolean }) {
  return <>
    <g transform="translate(14 12)">
      <rect width="206" height="108" rx="9" fill={wash} />
      <text x="12" y="18" className="mono" textAnchor="start">{workers ? 'Cloudflare Worker' : 'Hetzner VPS'}</text>
      <g transform="translate(11 43)"><Plate width={71} height={34} depth={4} /></g>
      <text x="46" y="64">{workers ? 'workers-rs' : 'Axum'}</text><path d="M86 60h22" />
      <g transform="translate(111 34)"><RustCore width={79} height={50} crate="app-core" /></g>
    </g>
    <path d="M220 70h19v-25h20m-20 25v30h20" />
    <g transform="translate(257 37)"><Database width={56} height={19} label={workers ? 'D1' : 'PG'} /></g>
    <g transform={workers ? 'translate(245 90)' : 'translate(250 90)'}><Pill width={workers ? 75 : 65} label={workers ? 'KV / DO' : 'Redis'} /></g>
    <g transform="translate(78 123)"><ProofMark /></g><text x="103" y="138" className="mono" textAnchor="start">Kani proofs</text>
    <path d="M173 131h13V102" strokeDasharray="3 4" />
  </>;
}

function KaniServices({ workers = false }: { workers?: boolean }) {
  return <>
    <g transform="translate(13 12)"><Plate width={66} height={24} depth={4} /></g><text x="46" y="28">Gateway</text>
    <path d="M83 24h167v40M92 24v27H82v13" /><text x="165" y="18" className="mono">{workers ? 'Service Bindings' : 'HTTP / gRPC'}</text>
    {['Auth', 'Billing'].map((service, index) => (
      <g key={service} transform={`translate(${9 + index * 168} 64)`}>
        <rect width="146" height="125" rx="8" fill={wash} /><text x="73" y="17">{service} {workers ? 'Worker' : 'API'}</text>
        <g transform="translate(9 33)"><RustCore width={128} height={42} crate={`svc-${service.toLowerCase()}-contract`} /></g>
        <g transform="translate(39 95)"><Database width={68} height={19} label={workers ? 'D1' : 'Postgres'} /></g>
      </g>
    ))}
    <path d="M82 189v20h168v-20" strokeDasharray="3 4" />
    <g transform="translate(105 199)"><Pill width={122} label={workers ? 'Cloudflare Queues' : 'NATS JetStream'} /></g>
    <g transform="translate(11 235)"><ProofMark />
      <text x="28" y="10" textAnchor="start">Kani checks both contract cores</text>
      <text x="28" y="26" textAnchor="start" className="mono">and shared types in contracts-common</text>
    </g>
  </>;
}

const sketches = {
  web: <WebApp />, workers: <CloudflareApp />, vps: <VpsApp />, lean: <LeanPrototype />,
  'kani-vps': <KaniMonolith />, 'kani-cf': <KaniMonolith workers />,
  'kani-vps-services': <KaniServices />, 'kani-cf-services': <KaniServices workers />,
} satisfies Record<PresetId, ReactNode>;

export function PresetSketch({ id }: { id: PresetId }) {
  return <span className="preset-sketch" aria-hidden="true">
    <svg viewBox={id.endsWith('-services') ? '0 0 330 272' : '0 0 330 152'} fill="none"
      stroke="currentColor" strokeWidth="1.45" strokeLinejoin="round" strokeLinecap="round" textAnchor="middle">
      {sketches[id]}
    </svg>
  </span>;
}
