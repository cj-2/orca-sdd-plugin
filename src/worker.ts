// Worker em Node. SOMENTE LEITURA sobre o projeto: usa só readdir/readFile/stat e, para git/gh,
// subcomandos de consulta (for-each-ref, rev-parse, pr list). Nada é escrito, nenhum teste roda.
// Do Orca usa só: lista de projetos/workspaces, mostrar um workspace e abrir arquivo no editor.
import { execFile } from 'node:child_process'
import { readFile, readdir, stat } from 'node:fs/promises'
import type { OrcaWorkerApi } from 'orca/worker'

import type { ProjectInfo, Snapshot, SpecInfo } from './protocol'
import {
  extractTestNotes,
  inferStage,
  locateInWorkspace,
  matchBranch,
  matchPr,
  parseChecklist,
  parseTasks,
  sortSpecNames,
  stageFiles,
  type Pr,
} from './sdd'

const DEFAULT_ROOT = 'D:/dev/projetos/tp'
const GIT_MAX_AGE_MS = 60_000
const GH_MAX_AGE_MS = 120_000

type Entry = { name: string; isFile: boolean; size: number; mtimeMs: number }

async function list(dir: string): Promise<Entry[]> {
  try {
    const names = await readdir(dir, { withFileTypes: true })
    const out: Entry[] = []
    for (const d of names) {
      if (d.isFile()) {
        const s = await stat(`${dir}/${d.name}`)
        out.push({ name: d.name, isFile: true, size: s.size, mtimeMs: s.mtimeMs })
      } else out.push({ name: d.name, isFile: false, size: 0, mtimeMs: 0 })
    }
    return out
  } catch {
    return []
  }
}

async function isDir(path: string): Promise<boolean> {
  try {
    return (await stat(path)).isDirectory()
  } catch {
    return false
  }
}

async function text(path: string): Promise<string | undefined> {
  try {
    return await readFile(path, 'utf8')
  } catch {
    return undefined
  }
}

function run(cmd: string, args: string[], cwd?: string): Promise<{ code: number; out: string }> {
  return new Promise(resolve => {
    execFile(cmd, args, { cwd, timeout: 20_000, windowsHide: true, maxBuffer: 8 * 1024 * 1024 }, (err, stdout) => {
      const code = err ? (typeof (err as { code?: unknown }).code === 'number' ? ((err as { code: number }).code) : 1) : 0
      resolve({ code, out: String(stdout ?? '') })
    })
  })
}

type GitState = {
  gitAt: number
  ghAt: number
  refs: string[]
  currentBranch: string | null
  prs: Pr[]
  prNote: string | null
}

export default function activate(orca: OrcaWorkerApi): void {
  const gits = new Map<string, GitState>()
  let last: Snapshot | null = null

  async function rootPath(): Promise<string> {
    const v = await orca.settings.get('projectPath')
    const raw = typeof v === 'string' && v.trim() ? v.trim() : DEFAULT_ROOT
    return raw.replace(/\\/g, '/').replace(/\/+$/, '')
  }

  /** A raiz (se tiver specs/) e cada subpasta direta que tenha specs/. Só leitura de diretórios. */
  async function discover(root: string): Promise<{ id: string; name: string; path: string }[]> {
    const out: { id: string; name: string; path: string }[] = []
    const base = root.split('/').filter(Boolean).pop() ?? root
    if (await isDir(`${root}/specs`)) out.push({ id: '.', name: base, path: root })
    const subs = (await list(root)).filter(e => !e.isFile && !e.name.startsWith('.') && e.name !== 'node_modules' && e.name !== 'specs')
    for (const e of subs.sort((a, b) => a.name.localeCompare(b.name))) {
      if (await isDir(`${root}/${e.name}/specs`)) out.push({ id: e.name, name: e.name, path: `${root}/${e.name}` })
    }
    if (out.length === 0) out.push({ id: '.', name: base, path: root })
    return out
  }

  async function signature(root: string, projects: { path: string }[]): Promise<string> {
    const parts: string[] = [root]
    for (const p of projects) {
      const names = sortSpecNames((await list(`${p.path}/specs`)).map(e => e.name))
      parts.push(p.path, names.join(','))
      for (const n of names) {
        for (const sub of ['', '/checklists']) {
          for (const e of await list(`${p.path}/specs/${n}${sub}`)) {
            if (e.isFile) parts.push(`${n}${sub}/${e.name}:${e.size}:${e.mtimeMs}`)
          }
        }
      }
    }
    return parts.join('|')
  }

  function gitFor(path: string): GitState {
    let g = gits.get(path)
    if (!g) {
      g = { gitAt: 0, ghAt: 0, refs: [], currentBranch: null, prs: [], prNote: 'ainda não consultado' }
      gits.set(path, g)
    }
    return g
  }

  function gitStale(projects: { path: string }[]): boolean {
    const now = Date.now()
    return projects.some(p => now - gitFor(p.path).gitAt > GIT_MAX_AGE_MS)
  }

  async function refreshGit(path: string, force: boolean): Promise<GitState> {
    const g = gitFor(path)
    const now = Date.now()
    if (force || now - g.gitAt > GIT_MAX_AGE_MS) {
      g.gitAt = now
      const r = await run('git', ['-C', path, 'for-each-ref', '--format=%(refname:short)', 'refs/heads', 'refs/remotes/origin'])
      g.refs = r.code === 0 ? r.out.split(/\r?\n/).filter(Boolean) : []
      const c = await run('git', ['-C', path, 'rev-parse', '--abbrev-ref', 'HEAD'])
      g.currentBranch = c.code === 0 ? c.out.trim() : null
    }
    if (force || now - g.ghAt > GH_MAX_AGE_MS) {
      g.ghAt = now
      const r = await run('gh', ['pr', 'list', '--state', 'all', '--limit', '200', '--json', 'number,headRefName,state,url'], path)
      if (r.code === 0) {
        try {
          g.prs = JSON.parse(r.out) as Pr[]
          g.prNote = null
        } catch {
          g.prs = []
          g.prNote = 'resposta do gh ilegível'
        }
      } else {
        g.prs = []
        g.prNote = 'gh indisponível, sem login ou sem remote'
      }
    }
    return g
  }

  async function loadProject(p: { id: string; name: string; path: string }, force: boolean): Promise<ProjectInfo> {
    const g = await refreshGit(p.path, force)
    const names = sortSpecNames((await list(`${p.path}/specs`)).map(e => e.name))
    const specs: SpecInfo[] = []
    for (const name of names) {
      const dir = `${p.path}/specs/${name}`
      const files = new Set((await list(dir)).filter(e => e.isFile).map(e => e.name))
      const specText = files.has('spec.md') ? await text(`${dir}/spec.md`) : undefined
      const tasksText = files.has('tasks.md') ? await text(`${dir}/tasks.md`) : undefined
      const t = tasksText
        ? parseTasks(tasksText)
        : { total: 0, done: 0, remaining: 0, groups: [], testTasks: { total: 0, done: 0 } }
      const stage = inferStage(
        { hasSpec: files.has('spec.md'), hasPlan: files.has('plan.md'), hasTasks: files.has('tasks.md'), specText },
        t,
      )
      const checklists: SpecInfo['checklists'] = []
      for (const e of await list(`${dir}/checklists`)) {
        if (!e.isFile || !e.name.endsWith('.md')) continue
        const c = await text(`${dir}/checklists/${e.name}`)
        if (c !== undefined) checklists.push({ name: e.name, ...parseChecklist(c) })
      }
      const ver = files.has('verification.md') ? await text(`${dir}/verification.md`) : undefined
      const resultFiles = [...files].filter(f => /(^|[-_.])(results?|junit|report)\b.*\.(json|xml|txt)$/i.test(f))
      specs.push({
        name,
        stage,
        total: t.total,
        done: t.done,
        groups: t.groups,
        testTasks: t.testTasks,
        checklists,
        testNotes: ver ? extractTestNotes(ver) : [],
        resultFiles,
        branch: matchBranch(name, g.refs),
        pr: matchPr(name, g.prs),
        files: stageFiles(files, specText, t.done),
      })
    }
    let error: string | null = null
    if (names.length === 0) {
      error = (await isDir(`${p.path}/specs`)) ? `Nenhuma spec em ${p.path}/specs` : `Pasta não encontrada: ${p.path}/specs`
    }
    return { id: p.id, name: p.name, path: p.path, error, currentBranch: g.currentBranch, prNote: g.prNote, specs }
  }

  const isLocal = (hostId: string | null) => hostId === null || hostId === 'local'

  orca.panels.handle('sdd.folders', async () => {
    const { projects } = await orca.host.call('project.list')
    return projects
      .filter(p => isLocal(p.hostId) && !p.hidden)
      .map(p => ({ name: p.name, path: p.path.replace(/\\/g, '/').replace(/\/+$/, '') }))
      .sort((a, b) => a.name.localeCompare(b.name))
  })

  orca.panels.handle('sdd.open', async ({ projectId, spec, stage }) => {
    const project = (await discover(await rootPath())).find(p => p.id === projectId)
    // Só nomes NNN-slug sem separadores: o painel não escolhe caminhos.
    if (!project || sortSpecNames([spec]).length === 0 || /[\\/]/.test(spec)) return { error: 'Spec não encontrada.' }
    const dir = project.path + '/specs/' + spec
    const names = new Set((await list(dir)).filter(e => e.isFile).map(e => e.name))
    const specText = names.has('spec.md') ? await text(dir + '/spec.md') : undefined
    const tasksText = names.has('tasks.md') ? await text(dir + '/tasks.md') : undefined
    const file = stageFiles(names, specText, tasksText ? parseTasks(tasksText).done : 0)[stage]
    if (!file) return { error: 'Esta etapa não tem arquivo.' }
    const { workspaces } = await orca.host.call('workspace.list')
    const found = locateInWorkspace(dir + '/' + file, workspaces.filter(w => isLocal(w.hostId)))
    if (!found) return { error: 'A pasta ' + project.path + ' não está no Orca. Adicione-a ao Orca para abrir os arquivos.' }
    await orca.host.call('workspace.open', { workspaceId: found.workspace.id })
    await orca.host.call('editor.open', { workspaceId: found.workspace.id, path: found.path })
    return { error: null }
  })

  orca.panels.handle('sdd.snapshot', async ({ since, force }) => {
    const root = await rootPath()
    const found = await discover(root)
    const sig = await signature(root, found)
    if (!force && !gitStale(found) && last && since === sig && last.signature === sig) {
      return { unchanged: true as const, signature: sig }
    }
    const projects: ProjectInfo[] = []
    for (const p of found) projects.push(await loadProject(p, Boolean(force)))
    const error = projects.every(p => p.specs.length === 0) ? (projects[0]?.error ?? null) : null
    last = { root, loadedAt: Date.now(), signature: sig, error, projects }
    return { unchanged: false as const, snapshot: last }
  })
}
