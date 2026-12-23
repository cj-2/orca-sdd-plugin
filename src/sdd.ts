// Funções puras: leem texto de arquivos do Spec Kit e devolvem dados. Sem I/O.

export type Group = { title: string; total: number; done: number }
export type Stage = 'specify' | 'clarify' | 'plan' | 'tasks' | 'implement' | 'done'

export type TaskSummary = {
  total: number
  done: number
  remaining: number
  groups: Group[]
  testTasks: { total: number; done: number }
}

const TASK = /^\s*[-*]\s+\[([ xX])\]\s+(.*)$/
const HEADING = /^(#{2,3})\s+(.*?)\s*$/

/** "Phase 3: User Story 1 — Foo (P1) 🎯 MVP" -> "Foo (P1)" ; "Phase 1: Setup" -> "Setup". */
export function cleanPhaseTitle(raw: string): string {
  let t = raw.replace(/^Phase\s+\d+\s*[:\-—–]\s*/i, '')
  t = t.replace(/^User Story\s+\d+\s*[:\-—–]\s*/i, '')
  t = t.replace(/^(História|Historia)\s+\d+\s*[:\-—–]\s*/i, '')
  t = t.replace(/\s*[\u{1F300}-\u{1FAFF}\u2600-\u27BF\uFE0F].*$/u, '')
  t = t.replace(/\(Priority:\s*(P\d)\)/i, '($1)')
  return t.trim()
}

/** Uma tarefa é "de teste" quando o início da descrição ou o subtítulo fala de teste. */
export function isTestTask(description: string, subheading: string): boolean {
  if (/\btest/i.test(subheading)) return true
  const head = description.replace(/^(\[[^\]]*\]\s*)+/, '').slice(0, 90)
  return /\b(test|teste|tests|testes|e2e|benchmark)/i.test(head)
}

export function parseTasks(md: string): TaskSummary {
  const groups: Group[] = []
  let current: Group | null = null
  let sub = ''
  let inFence = false
  const testTasks = { total: 0, done: 0 }
  for (const line of md.split(/\r?\n/)) {
    if (/^\s*```/.test(line)) {
      inFence = !inFence
      continue
    }
    if (inFence) continue
    const h = HEADING.exec(line)
    if (h) {
      if (h[1] === '##') {
        current = { title: cleanPhaseTitle(h[2] ?? ""), total: 0, done: 0 }
        groups.push(current)
        sub = ''
      } else sub = h[2] ?? ""
      continue
    }
    const m = TASK.exec(line)
    if (!m) continue
    if (!current) {
      current = { title: 'Tarefas', total: 0, done: 0 }
      groups.push(current)
    }
    const isDone = m[1] !== ' '
    current.total += 1
    if (isDone) current.done += 1
    if (isTestTask(m[2] ?? "", sub)) {
      testTasks.total += 1
      if (isDone) testTasks.done += 1
    }
  }
  const real = groups.filter(g => g.total > 0)
  const total = real.reduce((n, g) => n + g.total, 0)
  const done = real.reduce((n, g) => n + g.done, 0)
  return { total, done, remaining: total - done, groups: real, testTasks }
}

export function parseChecklist(md: string): { total: number; done: number } {
  let total = 0
  let done = 0
  for (const line of md.split(/\r?\n/)) {
    const m = TASK.exec(line)
    if (!m) continue
    total += 1
    if (m[1] !== ' ') done += 1
  }
  return { total, done }
}

export type Files = {
  hasSpec: boolean
  hasPlan: boolean
  hasTasks: boolean
  /** Texto de spec.md, para achar a seção de esclarecimentos. */
  specText?: string
}

export function needsClarify(specText: string | undefined): boolean {
  if (!specText) return false
  return /^##\s+Clarifi(cations|ca(ç|c)(õ|o)es)\b/im.test(specText) || /\[NEEDS CLARIFICATION/i.test(specText)
}

export function inferStage(files: Files, tasks: { total: number; done: number }): Stage {
  if (files.hasTasks) {
    if (tasks.total > 0 && tasks.done === tasks.total) return 'done'
    if (tasks.done > 0) return 'implement'
    return 'tasks'
  }
  if (files.hasPlan) return 'plan'
  if (needsClarify(files.specText)) return 'clarify'
  return 'specify'
}

export const STAGE_LABEL: Record<Stage, string> = {
  specify: 'Especificar',
  clarify: 'Clarificar',
  plan: 'Planejar',
  tasks: 'Tarefas geradas',
  implement: 'Implementar',
  done: 'Concluída',
}

export const STAGE_ORDER: Stage[] = ['specify', 'clarify', 'plan', 'tasks', 'implement', 'done']

/** Linhas de verification.md que dizem algo sobre o resultado de testes. */
export function extractTestNotes(md: string, max = 4): string[] {
  const out: string[] = []
  for (const raw of md.split(/\r?\n/)) {
    const line = raw.trim()
    if (!/^[-*|]/.test(line)) continue
    if (!/(verde|vermelh|falh|passou|passaram|green|pass(ed)?\b|fail(ed)?\b)/i.test(line)) continue
    if (!/(test|gradle|go test|npm|pnpm|vitest|playwright|cenário|scenario|lint)/i.test(line)) continue
    out.push(line.replace(/^[-*]\s+/, '').replace(/[`*]/g, '').slice(0, 140))
    if (out.length >= max) break
  }
  return out
}

/** Spec do SDD tem nome NNN-slug; ordena da mais recente (maior número) para a mais antiga. */
export function sortSpecNames(names: string[]): string[] {
  const num = (s: string) => parseInt(/^(\d+)/.exec(s)?.[1] ?? '-1', 10)
  return names
    .filter(n => /^\d+-/.test(n))
    .sort((a, b) => num(b) - num(a) || (a < b ? 1 : -1))
}

/** Branch com o mesmo nome da spec, local ou em origin. */
export function matchBranch(spec: string, refs: string[]): string | null {
  if (refs.includes(spec)) return spec
  if (refs.includes(`origin/${spec}`)) return `origin/${spec}`
  return null
}

export type Pr = { number: number; state: string; url: string; headRefName: string }

export function matchPr(spec: string, prs: Pr[]): { number: number; state: string; url: string } | null {
  const hits = prs.filter(p => p.headRefName === spec)
  if (hits.length === 0) return null
  const open = hits.find(p => p.state === 'OPEN')
  const p = open ?? hits.sort((a, b) => b.number - a.number)[0]
  if (!p) return null
  return { number: p.number, state: p.state, url: p.url }
}

/**
 * Arquivo que cada etapa abre. Clarificar só tem arquivo quando spec.md traz esclarecimentos;
 * Implementar acompanha o progresso em tasks.md; Concluída é registrada em verification.md.
 */
export function stageFiles(files: ReadonlySet<string>, specText: string | undefined, tasksDone: number): Partial<Record<Stage, string>> {
  const out: Partial<Record<Stage, string>> = {}
  if (files.has('spec.md')) {
    out.specify = 'spec.md'
    if (needsClarify(specText)) out.clarify = 'spec.md'
  }
  if (files.has('plan.md')) out.plan = 'plan.md'
  if (files.has('tasks.md')) {
    out.tasks = 'tasks.md'
    if (tasksDone > 0) out.implement = 'tasks.md'
  }
  if (files.has('verification.md')) out.done = 'verification.md'
  return out
}

/** O workspace mais específico que contém o arquivo, e o caminho do arquivo relativo à raiz dele. */
export function locateInWorkspace<T extends { path: string }>(file: string, workspaces: T[]): { workspace: T; path: string } | null {
  const norm = (p: string) => p.replace(/\\/g, '/').replace(/\/+$/, '')
  const target = norm(file)
  // Caminhos do Windows não diferenciam maiúsculas; os demais sim.
  const key = (p: string) => (/^[a-z]:/i.test(p) ? p.toLowerCase() : p)
  let best: { workspace: T; path: string } | null = null
  let length = 0
  for (const workspace of workspaces) {
    const root = norm(workspace.path)
    if (root.length > length && key(target).startsWith(key(root) + '/')) {
      best = { workspace, path: target.slice(root.length + 1) }
      length = root.length
    }
  }
  return best
}
