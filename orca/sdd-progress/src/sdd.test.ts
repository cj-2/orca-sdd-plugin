// Fixtures sintéticas: conteúdo inventado, só com o formato do Spec Kit.
import { assert, test } from 'orca/testing'

import {
  extractTestNotes,
  inferStage,
  matchBranch,
  matchPr,
  parseChecklist,
  parseTasks,
  sortSpecNames,
} from './sdd'

// Pequeno `expect` sobre assert, para manter os mesmos casos da versão do Claude Code.
function expect(actual: unknown) {
  return {
    toBe: (x: unknown) => assert.equal(actual, x),
    toEqual: (x: unknown) => assert.deepEqual(actual, x),
    toBeNull: () => assert.equal(actual, null),
    toHaveLength: (n: number) => assert.equal((actual as { length: number }).length, n),
    toContain: (x: string) => assert.ok(String(actual).includes(x), `${String(actual)} não contém ${x}`),
  }
}

// tasks.md sintético em português
const TASKS_032 = `# Tasks: Tema escuro

## Phase 1: Setup

- [X] T001 Criar a branch e confirmar a linha de base verde.

## Phase 2: Foundational (bloqueia as histórias)

- [X] T002 [P] Atualizar o teste que falha \`theme.spec.ts\`.
- [X] T003 Declarar as cores em \`theme.ts\`, até T002 ficar verde.
- [X] T004 [P] Escrever o teste que falha \`contrast.spec.ts\`.
- [X] T005 Implementar o contraste em \`contrast.ts\` até T004 ficar verde.

## Phase 3: User Story 1 — Alternar o tema (P1) 🎯 MVP

### Testes (escrever primeiro e ver falhar)

- [X] T011 [P] [US1] Teste de tela \`toggle.spec.ts\`.

### Implementação

- [X] T014 [US1] Criar o botão de alternar.

## Phase 5: User Story 3 — Lembrar a escolha (P1)

### Testes (escrever primeiro e ver falhar)

- [ ] T027 [P] [US3] Teste de armazenamento \`storage.spec.ts\`.
- [ ] T028 [P] [US3] Teste de recarga \`reload.spec.ts\`.

### Implementação

- [ ] T030 [US3] Salvar a preferência.
`

// tasks.md sintético: inglês, [x] minúsculo, subtítulo "Tests for"
const TASKS_001 = `---
description: "Task list — Cadastro de usuário"
---

## Phase 3: User Story 1 - Criar uma conta (Priority: P1) 🎯 MVP

### Tests for User Story 1 ⚠️ (escrever primeiro e ver falhar)

- [x] T008 [P] [US1] Escrever o teste de domínio que falha.

### Implementation for User Story 1 — api

- [x] T010 [US1] Adicionar a \`errors.go\`: \`ErrInvalidEmail\`.
- [x] T020 [US1] Acrescentar ao \`TestEndToEnd\` em \`e2e_test.go\`: cadastro.
`

// checklist sintético
const CHECKLIST = `# Specification Quality Checklist: Tema escuro

## Content Quality

- [X] No implementation details (languages, frameworks, APIs)
- [X] Focused on user value and business needs
- [ ] All mandatory sections completed
`

// spec.md sintético
const SPEC_CLARIFIED = `# Feature Specification: Cadastro

## Clarifications

### Session 2026-01-01

- Q: O e-mail precisa ser único? → A: Sim.
`
const SPEC_PLAIN = `# Feature Specification: Algo\n\n## User Scenarios\n`

// verification.md sintético
const VERIFICATION = `# Verificação: spec 032

## Fundação

- \`./gradlew test\`: verde.
- \`ThemeTest\` (5), \`ContrastTest\` (3): todos verdes.
- A tela foi recarregada.

| Execução | Tempo |
|---|---|
| 1 | 100 ms |
`

test('parseTasks conta caixas [X], [x] e [ ] e agrupa por fase', async () => {
  const t = parseTasks(TASKS_032)
  expect(t.total).toBe(10)
  expect(t.done).toBe(7)
  expect(t.remaining).toBe(3)
  expect(t.groups.map(g => [g.title, g.done, g.total])).toEqual([
    ['Setup', 1, 1],
    ['Foundational (bloqueia as histórias)', 4, 4],
    ['Alternar o tema (P1)', 2, 2],
    ['Lembrar a escolha (P1)', 0, 3],
  ])
})

test('parseTasks marca tarefas de teste pelo subtítulo e pela descrição', async () => {
  const t = parseTasks(TASKS_032)
  // T002, T004 (descrição), T011 (descrição+subtítulo), T027, T028 (abertas); T003/T005/T014/T030 não.
  expect(t.testTasks).toEqual({ total: 5, done: 3 })
  const e = parseTasks(TASKS_001)
  expect(e.total).toBe(3)
  expect(e.done).toBe(3)
  expect(e.groups[0]?.title).toBe('Criar uma conta (P1)')
  // T008 (subtítulo "Tests for"), T020 (TestEndToEnd); T010 não.
  expect(e.testTasks).toEqual({ total: 2, done: 2 })
})

test('parseTasks ignora caixas dentro de blocos de código e arquivo vazio', async () => {
  const md = '## Phase 1: Setup\n\n```\n- [ ] T999 exemplo\n```\n\n- [ ] T001 real\n'
  expect(parseTasks(md).total).toBe(1)
  expect(parseTasks('')).toEqual({ total: 0, done: 0, remaining: 0, groups: [], testTasks: { total: 0, done: 0 } })
})

test('parseChecklist conta itens', async () => {
  expect(parseChecklist(CHECKLIST)).toEqual({ total: 3, done: 2 })
})

test('inferStage percorre as etapas pelos arquivos', async () => {
  const none = { total: 0, done: 0 }
  expect(inferStage({ hasSpec: true, hasPlan: false, hasTasks: false, specText: SPEC_PLAIN }, none)).toBe('specify')
  expect(inferStage({ hasSpec: true, hasPlan: false, hasTasks: false, specText: SPEC_CLARIFIED }, none)).toBe('clarify')
  expect(inferStage({ hasSpec: true, hasPlan: true, hasTasks: false, specText: SPEC_CLARIFIED }, none)).toBe('plan')
  expect(inferStage({ hasSpec: true, hasPlan: true, hasTasks: true }, { total: 10, done: 0 })).toBe('tasks')
  expect(inferStage({ hasSpec: true, hasPlan: true, hasTasks: true }, { total: 10, done: 7 })).toBe('implement')
  expect(inferStage({ hasSpec: true, hasPlan: true, hasTasks: true }, { total: 10, done: 10 })).toBe('done')
  const t = parseTasks(TASKS_032)
  expect(inferStage({ hasSpec: true, hasPlan: true, hasTasks: true }, t)).toBe('implement')
})

test('extractTestNotes pega só linhas de resultado de teste', async () => {
  const notes = extractTestNotes(VERIFICATION)
  expect(notes).toHaveLength(2)
  expect(notes[0]).toContain('gradlew')
  expect(notes[1]).toContain('verdes')
})

test('sortSpecNames: da mais recente para a mais antiga, ignorando o que não é spec', async () => {
  expect(sortSpecNames(['001-user-signup', '032-x', '009-y', '023-z', 'README.md', '010-w'])).toEqual([
    '032-x',
    '023-z',
    '010-w',
    '009-y',
    '001-user-signup',
  ])
})

test('matchBranch e matchPr ligam a spec ao git', async () => {
  const refs = ['master', '031-export-report', 'origin/032-dark-theme']
  expect(matchBranch('031-export-report', refs)).toBe('031-export-report')
  expect(matchBranch('032-dark-theme', refs)).toBe('origin/032-dark-theme')
  expect(matchBranch('033-nova', refs)).toBeNull()
  const prs = [
    { headRefName: '031-export-report', number: 46, state: 'MERGED', url: 'https://github.com/o/r/pull/46' },
    { headRefName: '031-export-report', number: 40, state: 'CLOSED', url: 'https://github.com/o/r/pull/40' },
  ]
  expect(matchPr('031-export-report', prs)?.number).toBe(46)
  expect(matchPr('032-dark-theme', prs)).toBeNull()
})
