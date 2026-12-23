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
    },
  ] },
    { id: 'app-mobile', name: 'app-mobile', path: 'X:/p/app-mobile', error: null, currentBranch: null, prNote: 'sem remote', specs: [
      { name: '001-search', stage: 'specify', total: 0, done: 0, groups: [], testTasks: { total: 0, done: 0 }, checklists: [], testNotes: [], resultFiles: [], branch: null, pr: null },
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
