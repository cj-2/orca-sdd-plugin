# Specs SDD (plugin do Orca)

Painel na barra lateral direita do Orca, em português, com o andamento das specs do SDD (Spec Kit) de um projeto: etapa (Especificar, Clarificar, Planejar, Tarefas geradas, Implementar, Concluída), tarefas feitas/restantes por fase, testes registrados (tarefas de teste, checklists, `verification.md`, arquivos de resultado; "sem dados" quando não há) e branch/PR via `git` e `gh`. Specs da mais recente para a mais antiga; as em andamento ficam destacadas e abertas.

Somente leitura: o worker só lista e lê arquivos de `specs/` e roda `git for-each-ref`, `git rev-parse` e `gh pr list`. Não escreve no projeto nem executa testes. Atenção: o Orca não sandboxa um worker (`trusted-worker` roda com o acesso do seu usuário); a garantia de somente leitura vem do código de `src/worker.ts`.

- Configuração: **Caminho do projeto** (`projectPath`), padrão `D:/dev/projetos/tp`.
- Projetos: a raiz e cada subpasta direta que tenha `specs/` (ex.: `app-mobile`) aparecem como seções que abrem e fecham; o seletor **Projeto** mostra um só ou todos. Cada projeto usa o próprio git/gh.
- Filtro **Situação**: Todas, Pendentes (qualquer etapa antes de Concluída) ou Finalizadas.
- Atualização: automática a cada 5 s quando algum arquivo muda (git a cada 60 s, PRs a cada 120 s) e botão **Atualizar**.

## Instalar

```
orca plugin install ./orca/sdd-progress
```

Ele imprime o fingerprint de aprovação; confira as permissões (só `settings:own`) e repita com `--approve <fingerprint>`. Depois abra com `orca plugin open local.sdd-progress --panel specs`.

## Desenvolver

```
orca plugin validate . && orca plugin check . && orca plugin test .
```

`src/sdd.ts` é o mesmo parser da versão Claude Code em `claude-code/sdd-progress/hooks/lib/sdd.ts` (copiado, não compartilhado).
