import { defineCheck } from 'orca/testing'

export default defineCheck({
  // Sem a pasta do projeto: o painel mostra o aviso em vez de quebrar.
  semProjeto: { settings: { projectPath: 'X:/nao-existe' } },
})
