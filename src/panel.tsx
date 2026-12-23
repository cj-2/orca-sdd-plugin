// Painel "Specs SDD": componentes do Orca, sem DOM. Os dados vêm do worker (src/worker.ts).
import {
  atom,
  Badge,
  Box,
  Button,
  Callout,
  Collapsible,
  Heading,
  KeyValue,
  Link,
  Progress,
  plugin,
  RadioGroup,
  read,
  RelativeTime,
  Row,
  Select,
  set,
  Skeleton,
  Stack,
  Text,
  type PanelContext,
} from 'orca'

import type { ProjectInfo, Snapshot, SpecInfo } from './protocol'

const POLL_MS = 5000

const snapshot = atom<Snapshot | null>(null)
const failure = atom<string | null>(null)
const busy = atom(false)

type Filter = 'all' | 'pending' | 'done'
const filter = atom<Filter>('all')
const projectSel = atom<string>('all')

const STAGE_LABEL: Record<SpecInfo['stage'], string> = {
  specify: 'Especificar',
  clarify: 'Clarificar',
  plan: 'Planejar',
  tasks: 'Tarefas geradas',
  implement: 'Implementar',
  done: 'Concluída',
}

async function refresh(force: boolean): Promise<void> {
  if (force) set(busy, true)
  try {
    const since = read(snapshot)?.signature
    const input: { since?: string; force?: boolean } = {}
    if (force) input.force = true
    else if (since) input.since = since
    const answer = await plugin.request('sdd.snapshot', input)
    if (!answer.unchanged) set(snapshot, answer.snapshot)
    set(failure, null)
  } catch (err) {
    set(failure, `Falha ao ler as specs: ${(err as Error).message}`)
  } finally {
    if (force) set(busy, false)
  }
}

export function setup(ctx: PanelContext): void {
  void refresh(true)
  const timer = setInterval(() => void refresh(false), POLL_MS)
  ctx.subscriptions.push({ dispose: () => clearInterval(timer) })
}

function testsLine(s: SpecInfo): string {
  const done = s.checklists.reduce((n, c) => n + c.done, 0)
  const total = s.checklists.reduce((n, c) => n + c.total, 0)
  const parts = [
    s.testTasks.total > 0 ? `${s.testTasks.done}/${s.testTasks.total} tarefas de teste` : '',
    total > 0 ? `checklists ${done}/${total}` : '',
    s.resultFiles.length > 0 ? `resultado: ${s.resultFiles.join(', ')}` : '',
  ].filter(Boolean)
  if (parts.length > 0) return parts.join(' · ')
  return s.testNotes.length > 0 ? 'ver verification.md' : 'sem dados'
}

function SpecCard({ s, current, prNote }: { s: SpecInfo; current: boolean; prNote: string | null }) {
  const running = s.stage !== 'done'
  const git = s.branch ?? 'sem branch'
  const pr = s.pr ? `PR #${s.pr.number} (${s.pr.state.toLowerCase()})` : prNote ? 'PR: sem dados' : 'sem PR'
  return (
    <Box border={running ? 'warning' : true} paddingY="sm" paddingX="md" radius="md">
      <Collapsible title={`${running ? '▶' : '✓'} ${s.name}`} defaultOpen={running}
        description={`${STAGE_LABEL[s.stage]}${s.total > 0 ? ` · ${s.done}/${s.total}` : ''}${current ? ' · branch atual' : ''}`}>
        <Stack gap="sm">
          <Row gap="sm">
            <Badge tone={running ? 'warning' : 'success'}>{STAGE_LABEL[s.stage]}</Badge>
            {current && <Badge tone="accent">branch atual</Badge>}
          </Row>
          <KeyValue
            items={[
              s.total > 0
                ? { label: 'Tarefas', value: `${s.total} no total · ${s.done} feitas · ${s.total - s.done} restantes` }
                : { label: 'Tarefas', value: 'sem tasks.md' },
              { label: 'Testes', value: testsLine(s) },
              { label: 'Git', value: `${git} · ${pr}` },
            ]}
          />
          {s.groups.map(g => (
            <Progress key={g.title} label={`${g.title} (${g.done}/${g.total})`} value={Math.round((g.done / g.total) * 100)} />
          ))}
          {s.testNotes.map((n, i) => (
            <Text key={i} muted size="xs" truncate>
              · {n}
            </Text>
          ))}
          {s.pr && <Link href={s.pr.url}>{s.pr.url}</Link>}
        </Stack>
      </Collapsible>
    </Box>
  )
}

const isPending = (s: SpecInfo) => s.stage !== 'done'

function ProjectSection({ p, filt, open }: { p: ProjectInfo; filt: Filter; open: boolean }) {
  const pending = p.specs.filter(isPending).length
  const shown = p.specs.filter(s => (filt === 'all' ? true : filt === 'pending' ? isPending(s) : !isPending(s)))
  const desc = `${p.specs.length} specs · ${pending} pendentes · ${p.specs.length - pending} finalizadas`
  return (
    <Box border padding="sm" paddingX="md" radius="md">
      <Collapsible title={p.name} description={desc} defaultOpen={open}>
        <Stack gap="md">
          {p.error && <Callout tone="warning">{p.error}</Callout>}
          {p.prNote && <Text muted size="xs">PRs: {p.prNote}</Text>}
          {shown.length === 0 && !p.error && (
            <Text muted size="xs">Nenhuma spec {filt === 'pending' ? 'pendente' : 'finalizada'} neste projeto.</Text>
          )}
          {shown.map(s => (
            <SpecCard key={s.name} s={s} current={p.currentBranch === s.name} prNote={p.prNote} />
          ))}
        </Stack>
      </Collapsible>
    </Box>
  )
}

export default function Panel() {
  const snap = read(snapshot)
  const err = read(failure)
  const isBusy = read(busy)
  const filt = read(filter)
  const sel = read(projectSel)
  const all = snap ? snap.projects.flatMap(p => p.specs) : []
  const pendingN = all.filter(isPending).length
  const projects = snap ? snap.projects.filter(p => sel === 'all' || p.id === sel) : []
  const scoped = projects.flatMap(p => p.specs)
  const sPending = scoped.filter(isPending).length
  return (
    <Stack gap="md">
      <Row justify="between" align="center">
        <Heading level={2}>Specs SDD</Heading>
        <Button size="sm" variant="outline" icon="refresh" disabled={isBusy} onPress={() => refresh(true)}>
          Atualizar
        </Button>
      </Row>
      {err && <Callout tone="danger" title="Erro">{err}</Callout>}
      {!snap && !err && <Skeleton lines={4} label="Carregando specs" />}
      {snap && (
        <Stack gap="md">
          <Select
            label="Projeto"
            value={sel}
            onChange={v => set(projectSel, v)}
            options={[
              { value: 'all', label: `Todos os projetos (${all.length})` },
              ...snap.projects.map(p => ({ value: p.id, label: `${p.name} (${p.specs.length})` })),
            ]}
          />
          <RadioGroup
            label="Situação"
            orientation="horizontal"
            value={filt}
            onChange={v => set(filter, v as Filter)}
            options={[
              { value: 'all', label: `Todas (${scoped.length})` },
              { value: 'pending', label: `Pendentes (${sPending})` },
              { value: 'done', label: `Finalizadas (${scoped.length - sPending})` },
            ]}
          />
          <Text muted size="xs">
            {snap.projects.length} projetos · {all.length} specs · {pendingN} pendentes · lido <RelativeTime at={snap.loadedAt} />
          </Text>
          <Text muted size="xs" truncate>{snap.root}</Text>
          {snap.error && <Callout tone="warning">{snap.error}</Callout>}
          {projects.map(p => (
            <ProjectSection key={p.id} p={p} filt={filt} open={sel !== 'all' || p.specs.some(isPending)} />
          ))}
        </Stack>
      )}
    </Stack>
  )
}
