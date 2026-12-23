# Specs SDD (plugin do Orca)

Painel na barra lateral direita do Orca, em português, com o andamento das specs do SDD (Spec Kit) de um projeto: etapa (Especificar, Clarificar, Planejar, Tarefas geradas, Implementar, Concluída), tarefas feitas/restantes por fase, testes registrados (tarefas de teste, checklists, `verification.md`, arquivos de resultado; "sem dados" quando não há) e branch/PR via `git` e `gh`. Specs da mais recente para a mais antiga; as em andamento ficam destacadas e abertas.

- Pasta do projeto: escolhida no painel, em **Pasta do projeto** (lista dos projetos do Orca neste computador, ou o caminho digitado); a escolha persiste. O Orca não oferece a plugins um seletor de pasta do sistema.
- Etapas clicáveis: abrem o arquivo no editor do Orca. Etapa sem arquivo não é link.

| Etapa | Arquivo |
| --- | --- |
| Especificar | `spec.md` |
| Clarificar | `spec.md`, se tiver seção de esclarecimentos ou `[NEEDS CLARIFICATION` |
| Planejar | `plan.md` |
| Tarefas | `tasks.md` |
| Implementar | `tasks.md`, depois da primeira tarefa feita |
| Concluída | `verification.md` |

Abrir um arquivo exige que a pasta (ou uma pasta acima dela) seja um workspace do Orca; o Orca passa a mostrar esse workspace.

Somente leitura: o worker só lista e lê arquivos de `specs/` e roda `git for-each-ref`, `git rev-parse` e `gh pr list`. Não escreve no projeto nem executa testes. Atenção: o Orca não sandboxa um worker (`trusted-worker` roda com o acesso do seu usuário); a garantia de somente leitura vem do código de `src/worker.ts`.

- Configuração: **Caminho do projeto** (`projectPath`), padrão `D:/dev/projetos/tp`.
- Projetos: a raiz e cada subpasta direta que tenha `specs/` (ex.: `app-mobile`) aparecem como seções que abrem e fecham; o seletor **Projeto** mostra um só ou todos. Cada projeto usa o próprio git/gh.
- Filtro **Situação**: Todas, Pendentes (qualquer etapa antes de Concluída) ou Finalizadas.
- Atualização: automática a cada 5 s quando algum arquivo muda (git a cada 60 s, PRs a cada 120 s) e botão **Atualizar**.

## Instalar

```
orca plugin install cj-2/orca-sdd-plugin
orca plugin install .   # a partir de uma cópia local
```

Ele imprime o fingerprint de aprovação; confira as permissões:

- `settings:own`: guardar a pasta escolhida;
- `workspace:read`: listar projetos e workspaces (também daria acesso a nomes de branch, estado dos agentes e terminais, que o plugin não usa);
- `workspace:write`: abrir o arquivo no editor (também permitiria renomear e abrir workspaces, ocultar projetos, focar terminais e rodar comandos do Orca; o plugin só mostra o workspace e abre o arquivo).

Depois repita com `--approve <fingerprint>` e abra com `orca plugin open local.sdd-progress --panel specs`.

## Desenvolver

```
orca plugin validate . && orca plugin check . && orca plugin test .
```

