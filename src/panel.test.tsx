import { assert, mockHost, mount, test } from 'orca/testing'

import * as panel from './panel'
import type { Snapshot } from './protocol'

const snap: Snapshot = {
  root: 'X:/p',
  loadedAt: Date.now(),
  error: null,
  signature: 's1',
  projects: [
    { id: '.', name: 'demo', path: 'X:/p', error: null, currentBranch: '002-nova', prNote: null, specs: [
    {
      name: '002-nova',
      stage: 'implement',
      total: 4,
      done: 1,
      groups: [{ title: 'Setup', total: 4, done: 1 }],
      testTasks: { total: 2, done: 0 },
      checklists: [],
      testNotes: [],
      resultFiles: [],
      branch: '002-nova',
      pr: { number: 7, state: 'OPEN', url: 'https://github.com/o/r/pull/7' },
      files: { specify: 'spec.md', plan: 'plan.md', tasks: 'tasks.md', implement: 'tasks.md' },
    },
    {
      name: '001-velha',
      stage: 'done',
      total: 2,
      done: 2,
      groups: [{ title: 'Setup', total: 2, done: 2 }],
      testTasks: { total: 0, done: 0 },
      checklists: [],
      testNotes: [],
      resultFiles: [],
      branch: null,
      pr: null,
      files: {},
    },
  ] },
    { id: 'app-mobile', name: 'app-mobile', path: 'X:/p/app-mobile', error: null, currentBranch: null, prNote: 'sem remote', specs: [
      { name: '001-search', stage: 'specify', total: 0, done: 0, groups: [], testTasks: { total: 0, done: 0 }, checklists: [], testNotes: [], resultFiles: [], branch: null, pr: null, files: {} },
    ] },
  ],
}

test('mostra as specs em português e o botão Atualizar relê', async () => {
  let calls = 0
  const host = mockHost({
    requests: {
      'sdd.snapshot': () => {
        calls += 1
        return { unchanged: false, snapshot: snap }
      },
    },
  })
  const view = await mount(panel, { host })
  assert.ok(view.find({ text: /002-nova/ }))
  assert.ok(view.find({ text: /001-velha/ }))
  assert.ok(view.find({ text: /Implementar/ }))
  assert.ok(view.find({ text: /2 projetos/ }))
  assert.ok(view.find({ text: /app-mobile/ }))
  assert.ok(view.find({ text: /001-search/ }))
  const before = calls
  await view.press({ text: 'Atualizar' })
  assert.ok(calls > before)
  assert.deepEqual(view.errors, [])
  await view.unmount()
})

test('filtros de pendentes/finalizadas e seletor de projeto', async () => {
  const host = mockHost({ requests: { 'sdd.snapshot': () => ({ unchanged: false, snapshot: snap }) } })
  const view = await mount(panel, { host })
  await view.select({ label: 'Projeto' }, 'app-mobile')
  assert.ok(view.find({ text: /001-search/ }))
  assert.ok(!view.find({ text: /002-nova/ }))
  await view.select({ label: 'Projeto' }, 'all')
  await view.select({ label: 'Situação' }, 'done')
  assert.ok(view.find({ text: /001-velha/ }))
  assert.ok(!view.find({ text: /002-nova/ }))
  assert.deepEqual(view.errors, [])
  await view.unmount()
})

test('etapa com arquivo é link e abre; sem arquivo é só texto', async () => {
  const opened: unknown[] = []
  const host = mockHost({
    requests: {
      'sdd.snapshot': () => ({ unchanged: false, snapshot: snap }),
      'sdd.folders': () => [],
      'sdd.open': input => {
        opened.push(input)
        return { error: opened.length > 1 ? 'pasta fora do Orca' : null }
      },
    },
  })
  const view = await mount(panel, { host })
  assert.ok(view.find({ type: 'Link', text: 'Planejar' }))
  assert.equal(view.find({ type: 'Link', text: 'Concluída' }), null)
  await view.press({ type: 'Link', text: 'Planejar' })
  assert.deepEqual(opened, [{ projectId: '.', spec: '002-nova', stage: 'plan' }])
  await view.press({ type: 'Link', text: 'Tarefas' })
  assert.ok(view.find({ text: /pasta fora do Orca/ }))
  assert.deepEqual(view.errors, [])
  await view.unmount()
})

test('escolher a pasta pela lista ou pelo campo grava a configuração', async () => {
  const host = mockHost({
    requests: {
      'sdd.snapshot': () => ({ unchanged: false, snapshot: snap }),
      'sdd.folders': () => [{ name: 'outro', path: 'X:/outro' }],
    },
  })
  const view = await mount(panel, { host })
  await view.toggle({ label: 'Pasta do projeto' })
  await view.select({ label: 'Projetos do Orca' }, 'X:/outro')
  assert.equal(host.data().settings.projectPath, 'X:/outro')
  await view.type({ label: 'Outra pasta' }, 'X:/digitada', { submit: true })
  assert.equal(host.data().settings.projectPath, 'X:/digitada')
  assert.deepEqual(view.errors, [])
  assert.deepEqual(view.refusals, [])
  await view.unmount()
})
