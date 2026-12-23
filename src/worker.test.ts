// O worker lê uma pasta de projeto de mentira (fixture sintética).
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { assert, mockHost, mountWorker, test } from 'orca/testing'

import * as main from './worker'

function fixture(): string {
  const root = mkdtempSync(join(tmpdir(), 'sdd-'))
  const a = join(root, 'specs', '031-export-report')
  const b = join(root, 'specs', '032-dark-theme')
  mkdirSync(join(b, 'checklists'), { recursive: true })
  mkdirSync(a, { recursive: true })
  writeFileSync(join(a, 'spec.md'), '# s\n')
  writeFileSync(join(a, 'plan.md'), '# p\n')
  writeFileSync(join(a, 'tasks.md'), '## Phase 1: Setup\n\n- [X] T001 a\n- [X] T002 Teste b\n')
  writeFileSync(join(b, 'spec.md'), '# s\n')
  writeFileSync(join(b, 'plan.md'), '# p\n')
  writeFileSync(
    join(b, 'tasks.md'),
    '## Phase 1: Setup\n\n- [X] T001 a\n\n## Phase 3: User Story 1 — A tela (P1)\n\n### Testes\n\n- [ ] T011 [P] [US1] Teste instrumentado `X.kt`.\n',
  )
  writeFileSync(join(b, 'checklists', 'requirements.md'), '- [X] a\n- [ ] b\n')
  writeFileSync(join(b, 'verification.md'), '- `./gradlew :core:test`: verde.\n')
  const c = join(root, 'app-mobile', 'specs', '001-search')
  mkdirSync(c, { recursive: true })
  writeFileSync(join(c, 'spec.md'), '# s\n')
  mkdirSync(join(root, 'app-api'), { recursive: true })
  return root
}

test('lê as specs, da mais recente para a mais antiga, e responde unchanged', async () => {
  const root = fixture()
  const host = mockHost({ settings: { projectPath: root } })
  const worker = await mountWorker(main, { host })
  const first = (await worker.request('sdd.snapshot', {})) as any
  assert.equal(first.unchanged, false)
  const projects = first.snapshot.projects
  assert.deepEqual(projects.map((p: any) => p.id), ['.', 'app-mobile'])
  assert.deepEqual(projects[1].specs.map((s: any) => s.name), ['001-search'])
  assert.equal(projects[1].specs[0].stage, 'specify')
  const specs = projects[0].specs
  assert.deepEqual(specs.map((s: any) => s.name), ['032-dark-theme', '031-export-report'])
  assert.equal(specs[0].stage, 'implement')
  assert.equal(specs[0].total, 2)
  assert.equal(specs[0].done, 1)
  assert.deepEqual(specs[0].checklists, [{ name: 'requirements.md', total: 2, done: 1 }])
  assert.equal(specs[0].testNotes.length, 1)
  assert.equal(specs[1].stage, 'done')
  assert.equal(specs[1].branch, null)
  assert.deepEqual(specs[0].files, {
    specify: 'spec.md',
    plan: 'plan.md',
    tasks: 'tasks.md',
    implement: 'tasks.md',
    done: 'verification.md',
  })

  const again = (await worker.request('sdd.snapshot', { since: first.snapshot.signature })) as any
  assert.equal(again.unchanged, true)
  assert.deepEqual(worker.refusals, [])
  await worker.deactivate()
})

test('pasta inexistente vira aviso, não exceção', async () => {
  const host = mockHost({ settings: { projectPath: join(tmpdir(), 'nao-existe-sdd') } })
  const worker = await mountWorker(main, { host })
  const r = (await worker.request('sdd.snapshot', {})) as any
  assert.equal(r.snapshot.projects[0].specs.length, 0)
  assert.ok(String(r.snapshot.error).includes('Pasta não encontrada'))
  await worker.deactivate()
})

test('abre o arquivo da etapa no workspace mais específico', async () => {
  const root = fixture()
  const host = mockHost({
    settings: { projectPath: root },
    results: {
      'workspace.list': {
        workspaces: [
          { id: 'pai', kind: 'folder', name: 'pai', path: tmpdir(), branch: null, hostId: null },
          { id: 'raiz', kind: 'folder', name: 'raiz', path: root, branch: null, hostId: 'local' },
          { id: 'remoto', kind: 'folder', name: 'remoto', path: join(root, 'specs'), branch: null, hostId: 'ssh:x' },
        ],
        truncated: false,
      },
      'workspace.open': { opened: true },
      'editor.open': { opened: true },
    },
  })
  const worker = await mountWorker(main, { host })
  const open = (spec: string, stage: any) => worker.request('sdd.open', { projectId: '.', spec, stage })
  assert.deepEqual(await open('032-dark-theme', 'plan'), { error: null })
  assert.deepEqual(host.callsOf('workspace.open'), [{ workspaceId: 'raiz' }])
  assert.deepEqual(host.callsOf('editor.open'), [
    { workspaceId: 'raiz', path: 'specs/032-dark-theme/plan.md' },
  ])
  assert.ok(((await open('031-export-report', 'done')) as any).error)
  assert.ok(((await open('../031-export-report', 'plan')) as any).error)
  assert.equal(host.callsOf('editor.open').length, 1)
  assert.deepEqual(worker.refusals, [])
  await worker.deactivate()
})

test('lista os projetos locais do Orca e avisa quando a pasta não está no Orca', async () => {
  const root = fixture()
  const host = mockHost({
    settings: { projectPath: root },
    results: {
      'project.list': {
        projects: [
          { id: '1', name: 'demo', kind: 'git', hostId: 'local', path: 'X:\\demo' },
          { id: '2', name: 'longe', kind: 'git', hostId: 'ssh:x', path: '/longe' },
        ],
        truncated: false,
      },
      'workspace.list': { workspaces: [], truncated: false },
    },
  })
  const worker = await mountWorker(main, { host })
  assert.deepEqual(await worker.request('sdd.folders', {}), [{ name: 'demo', path: 'X:/demo' }])
  const r = (await worker.request('sdd.open', { projectId: '.', spec: '032-dark-theme', stage: 'plan' })) as any
  assert.ok(r.error.includes('não está no Orca'))
  assert.equal(host.callsOf('editor.open').length, 0)
  await worker.deactivate()
})
