import { createBrowserRouter, Navigate } from 'react-router'
import { WorkbenchPage } from '../pages/WorkbenchPage'
import { AppShell } from './AppShell'

// Heavier pages are code-split so the first screen loads fast.
const lazyPage = (load: () => Promise<Record<string, unknown>>, name: string) => async () => ({ Component: (await load())[name] as React.ComponentType })

export const router = createBrowserRouter([
  {
    path: '/',
    element: <AppShell />,
    hydrateFallbackElement: <div className="p-8 text-sm text-muted">Loading PackTwin…</div>,
    children: [
      { index: true, element: <Navigate to="/workbench" replace /> },
      { path: 'workbench', element: <WorkbenchPage /> },
      { path: 'mission', element: <Navigate to="/diagnose" replace /> }, // old links: the mission now runs on Diagnose
      { path: 'diagnose', lazy: lazyPage(() => import('../pages/DiagnosePage'), 'DiagnosePage') },
      { path: 'compare', lazy: lazyPage(() => import('../pages/ComparePage'), 'ComparePage') },
      { path: 'evidence', lazy: lazyPage(() => import('../pages/EvidencePage'), 'EvidencePage') },
      { path: 'setup', lazy: lazyPage(() => import('../pages/SetupPage'), 'SetupPage') },
      { path: 'verdict', element: <Navigate to="/verdict/B" replace /> },
      { path: 'verdict/:id', lazy: async () => { const m = await import('../pages/VerdictPage'); return { Component: m.VerdictPage, loader: m.loader } } },
      { path: 'judge', lazy: lazyPage(() => import('../pages/JudgePage'), 'JudgePage') },
      { path: '*', element: <Navigate to="/workbench" replace /> },
    ],
  },
])

