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
