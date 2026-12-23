import { defineCheck } from 'orca/testing'

export default defineCheck({
  // Sem a pasta do projeto: o painel mostra o aviso em vez de quebrar.
  semProjeto: { settings: { projectPath: 'X:/nao-existe' } },
  // Dados de mentira, para conferir o seletor de pasta e as etapas clicáveis.
  comSpecs: {
    requests: {
      'sdd.folders': () => [{ name: 'demo', path: 'X:/demo' }],
      'sdd.snapshot': () => ({
        unchanged: false,
        snapshot: {
          root: 'X:/demo',
          loadedAt: 0,
          signature: 's',
          error: null,
          projects: [
            {
              id: '.', name: 'demo', path: 'X:/demo', error: null, currentBranch: null, prNote: null,
              specs: [
                {
                  name: '002-nova', stage: 'implement', total: 4, done: 1,
                  groups: [{ title: 'Setup', total: 4, done: 1 }], testTasks: { total: 0, done: 0 },
                  checklists: [], testNotes: [], resultFiles: [], branch: null, pr: null,
                  files: { specify: 'spec.md', plan: 'plan.md', tasks: 'tasks.md', implement: 'tasks.md' },
                },
              ],
            },
          ],
        },
      }),
    },
  },
})
