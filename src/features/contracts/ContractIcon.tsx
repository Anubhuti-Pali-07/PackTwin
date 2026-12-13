import type { IconKind } from './contractsStore'

/** Simple line-art icons drawn in SVG, centred on (0, 0), about 34 px across. */
export function ContractIcon({ kind, color }: { kind: IconKind; color: string }) {
  const s = { stroke: color, strokeWidth: 2.2, fill: 'none', strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const }
  switch (kind) {
    case 'cell':
      return (
        <g {...s}>
          <path d="M-9,-11 V11 A9,4 0 0 0 9,11 V-11" />
          <ellipse cx={0} cy={-11} rx={9} ry={4} />
          <path d="M-3,-17 h6" />
          <path d="M-2,0 h4 M0,-2 v4" />
        </g>
      )
    case 'electrical':
      return <path d="M3,-16 L-8,2 H0 L-3,16 L9,-3 H1 Z" fill={color} stroke={color} strokeWidth={1.5} strokeLinejoin="round" />
    case 'thermal':
      return (
        <g {...s}>
          <path d="M-3,6 V-12 A3,3 0 0 1 3,-12 V6" />
          <circle cx={0} cy={10} r={6} fill={color} />
          <path d="M6,-10 h4 M6,-5 h3 M6,0 h4" />
        </g>
      )
    case 'sensing':
      return (
        <g {...s}>
          <circle cx={0} cy={4} r={4} fill={color} />
          <path d="M-7,-3 A10,10 0 0 1 7,-3" />
          <path d="M-12,-8 A17,17 0 0 1 12,-8" />
          <path d="M0,8 v8" />
        </g>
      )
    case 'protection':
      return (
        <g {...s}>
          <rect x={-10} y={-10} width={20} height={20} rx={2} />
          <rect x={-4} y={-4} width={8} height={8} fill={color} />
          <path d="M-6,-14 v4 M0,-14 v4 M6,-14 v4 M-6,10 v4 M0,10 v4 M6,10 v4 M-14,-5 h4 M-14,5 h4 M10,-5 h4 M10,5 h4" />
        </g>
      )
    case 'charging':
      return (
        <g {...s}>
          <path d="M-8,-6 H8 V2 A8,8 0 0 1 -8,2 Z" />
          <path d="M-4,-14 v8 M4,-14 v8 M0,10 v7" />
        </g>
      )
    case 'mechanical':
      return (
        <g {...s}>
          <path d="M0,-14 L12,-7 V7 L0,14 L-12,7 V-7 Z" />
          <path d="M-12,-7 L0,0 L12,-7 M0,0 V14" />
        </g>
      )
    case 'cost':
      return (
        <text x={0} y={9} textAnchor="middle" fontSize={26} fontWeight={700} fill={color}>₹</text>
      )
    case 'vehicle':
      return (
        <g {...s}>
          <circle cx={-10} cy={8} r={5} />
          <circle cx={11} cy={8} r={5} />
          <path d="M-5,8 H5 L9,-4 H14 M9,-4 L6,-12 H1 M-10,3 L-4,-4 H5" />
        </g>
      )
    case 'rider':
      return (
        <g {...s}>
          <circle cx={0} cy={-9} r={5} />
          <path d="M-11,15 A11,11 0 0 1 11,15" />
          <path d="M0,-4 V4" />
        </g>
      )
    case 'operator':
      return (
        <g {...s}>
          <path d="M-13,14 V-4 L0,-13 L13,-4 V14 Z" />
          <rect x={-5} y={3} width={10} height={11} />
          <path d="M-8,-3 h4 M4,-3 h4" />
        </g>
      )
    default:
      return (
        <g {...s}>
          <rect x={-11} y={-11} width={22} height={22} rx={5} />
          <path d="M-5,0 h10 M0,-5 v10" />
        </g>
      )
  }
}
