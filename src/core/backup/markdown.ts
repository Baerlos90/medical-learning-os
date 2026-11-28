import type { DbDump, SkillNode } from '../db/types';
import { ACTIVITY_KIND_LABEL, ACTIVITY_STATUS_LABEL } from '../db/types';
import { ASSESSMENT_LABEL, EPISTEMIC_LABEL, STATUS_LABEL, levelLabel } from '../db/types';
import { childrenMap } from '../db/tree';

/** Export Markdown leggibile del curriculum (per stampa, Obsidian, revisione con LLM). */
export function curriculumToMarkdown(d: DbDump, exportedAt = new Date()): string {
  const kids = childrenMap(d.nodes);
  const byId = new Map(d.nodes.map((n) => [n.id, n]));
  const srcById = new Map(d.sources.map((s) => [s.id, s]));
  const title = (id: string) => byId.get(id)?.title ?? '?';
  const out: string[] = [
    '# Medical Learning OS — Curriculum',
    '',
    `_Esportato il ${exportedAt.toLocaleString('it-IT')}. Contenuti in stato "Bozza" non sono revisionati._`,
    '',
  ];

  const renderNode = (n: SkillNode, depth: number) => {
    out.push(`${'#'.repeat(Math.min(depth + 2, 6))} ${n.title}`, '');
    const flags = [`${levelLabel(depth)}`, `Stato: ${STATUS_LABEL[n.status]}`];
    if (n.weight !== null && n.weight !== undefined) flags.push(`Peso: ${n.weight}%`);
    if (n.focus) flags.push('★ In focus');
    if (n.timeCritical) flags.push('⏱ Tempo-critica');
    if (n.tags.length) flags.push(`Tag: ${n.tags.join(', ')}`);
    out.push(`_${flags.join(' · ')}_`, '');
    if (n.description.trim()) out.push(n.description.trim(), '');

    const objs = d.objectives.filter((o) => o.nodeId === n.id).sort((a, b) => a.order - b.order);
    if (objs.length)
      out.push(
        '**Obiettivi** (spuntati = segnati come raggiunti, autovalutazione)',
        ...objs.map((o) => `- [${o.achievedAt ? 'x' : ' '}] ${o.text}`),
        '',
      );

    const req = d.edges.filter((e) => e.kind === 'prerequisite' && e.target === n.id).map((e) => title(e.source));
    const unl = d.edges.filter((e) => e.kind === 'prerequisite' && e.source === n.id).map((e) => title(e.target));
    const cross = d.edges
      .filter((e) => e.kind === 'crosslink' && (e.source === n.id || e.target === n.id))
      .map((e) => title(e.source === n.id ? e.target : e.source));
    if (req.length) out.push(`**Prerequisiti:** ${req.join(', ')}`, '');
    if (unl.length) out.push(`**Propedeutica a:** ${unl.join(', ')}`, '');
    if (cross.length) out.push(`**Collegamenti trasversali:** ${cross.join(', ')}`, '');

    const asmt = d.assessments.filter((a) => a.nodeId === n.id);
    if (asmt.length) {
      out.push('**Verifiche**');
      for (const a of asmt) {
        out.push(`- [${ASSESSMENT_LABEL[a.type]} · ${STATUS_LABEL[a.status]}] ${a.prompt.replace(/\n/g, ' ')}`);
        if (a.answer.trim()) out.push(`  - Risposta: ${a.answer.replace(/\n/g, ' ')}`);
      }
      out.push('');
    }
    const srcs = n.sourceIds.map((id) => srcById.get(id)).filter(Boolean);
    if (srcs.length) out.push('**Fonti**', ...srcs.map((s) => `- ${s!.title}${s!.year ? ` (${s!.year})` : ''}`), '');
    const att = d.attachments.filter((a) => a.nodeId === n.id);
    if (att.length) out.push(`**Allegati:** ${att.map((a) => a.name).join(', ')}`, '');

    for (const c of kids.get(n.id) ?? []) renderNode(c, depth + 1);
  };
  for (const root of kids.get(null) ?? []) renderNode(root, 0);

  if (d.activities.length) {
    out.push('---', '', '## Attività formative', '');
    for (const a of d.activities) {
      const when = [a.startDate, a.endDate && a.endDate !== a.startDate ? a.endDate : null].filter(Boolean).join(' → ');
      out.push(
        `- **${a.title}** — ${ACTIVITY_KIND_LABEL[a.kind]}, ${ACTIVITY_STATUS_LABEL[a.status]}` +
          (a.provider ? `, ${a.provider}` : '') +
          (when ? `, ${when}` : '') +
          (a.areaId ? ` · ${title(a.areaId)}` : ''),
      );
    }
    out.push('');
  }

  if (d.sources.length) {
    out.push('---', '', '## Fonti', '');
    for (const s of [...d.sources].sort((a, b) => a.title.localeCompare(b.title))) {
      const bits = [s.publisher, s.year?.toString(), s.version && `v. ${s.version}`, s.page && `p. ${s.page}`].filter(Boolean);
      out.push(
        `- **${s.title}**${bits.length ? ` — ${bits.join(', ')}` : ''} · ${EPISTEMIC_LABEL[s.epistemicStatus]}` +
          (s.verifiedAt ? ` (verificata ${s.verifiedAt.slice(0, 10)})` : '') +
          (s.url ? ` · ${s.url}` : ''),
      );
    }
    out.push('');
  }
  return out.join('\n');
}
