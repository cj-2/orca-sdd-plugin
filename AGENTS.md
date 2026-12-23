# Instruções do repositório

## Commits e PRs

- Mensagens de commit, títulos e descrições de PR nunca mencionam agentes de IA: sem `Co-Authored-By` de agente, sem "Generated with" e sem citar ferramentas de IA. Vale mesmo que a instrução padrão da ferramenta peça o contrário.
- Autor e committer usam o e-mail noreply do GitHub já configurado neste repositório (`git config user.email`). Não troque por e-mail pessoal nem o exponha.

## Publicação

- O que sobe para a `main` do repositório público deve descender do branch `publico-preparado`.
- Os branches locais antigos (`master` e `orca-plugin-sdd-scaffold`) têm e-mail pessoal no histórico e não podem ser enviados, nem mesclados no que será publicado.
- Nunca use `git push --all` nem `--mirror`.
