// Contrato painel <-> worker: declarado uma vez, lido por panel.tsx e worker.ts.
export type GroupInfo = { title: string; total: number; done: number }

export type SpecInfo = {
  name: string
  stage: 'specify' | 'clarify' | 'plan' | 'tasks' | 'implement' | 'done'
  total: number
  done: number
  groups: GroupInfo[]
  testTasks: { total: number; done: number }
  checklists: { name: string; total: number; done: number }[]
  testNotes: string[]
  resultFiles: string[]
  branch: string | null
  pr: { number: number; state: string; url: string } | null
  /** Arquivo de cada etapa, relativo à pasta da spec; etapa sem arquivo fica de fora. */
  files: StageFiles
}

export type StageFiles = Partial<Record<SpecInfo['stage'], string>>

/** Um projeto registrado no Orca, neste computador. */
export type Folder = { name: string; path: string }

/** Um projeto com pasta specs/: a raiz configurada ou um subprojeto direto dela (ex.: app-mobile). */
export type ProjectInfo = {
  id: string
  name: string
  path: string
  error: string | null
  currentBranch: string | null
  prNote: string | null
  specs: SpecInfo[]
}

export type Snapshot = {
  root: string
  loadedAt: number
  signature: string
  error: string | null
  projects: ProjectInfo[]
}

declare module 'orca' {
  interface PluginRequests {
    /** Lê as specs. Com `since` igual à assinatura atual (e sem `force`), responde `unchanged`. */
    'sdd.snapshot': {
      input: { since?: string; force?: boolean }
      output: { unchanged: true; signature: string } | { unchanged: false; snapshot: Snapshot }
    }
    /** Projetos do Orca, para escolher a pasta no painel. */
    'sdd.folders': { input: Record<string, never>; output: Folder[] }
    /** Abre no editor do Orca o arquivo de uma etapa. O worker monta o caminho; o painel não o informa. */
    'sdd.open': {
      input: { projectId: string; spec: string; stage: SpecInfo['stage'] }
      output: { error: string | null }
    }
  }
}
