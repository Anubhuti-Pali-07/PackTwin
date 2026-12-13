const FIXED: Record<string, string> = { baseline: '#8a99a8', A: '#6b4fa8', B: '#1f5fbf' }
const EXTRA = ['#0f8b8d', '#b5487a', '#7a8a1a', '#c27c0e']

export function designColor(id: string, index: number): string {
  return FIXED[id] ?? EXTRA[index % EXTRA.length]
}
