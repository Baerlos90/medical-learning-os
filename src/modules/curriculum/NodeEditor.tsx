import { ArrowLeft, Hourglass, Plus } from 'lucide-react';
import type { Curriculum } from './useCurriculum';
import type { ContentStatus, SkillNode } from '../../core/db/types';
import { STATUS_LABEL, levelLabel } from '../../core/db/types';
import { ancestorPath } from '../../core/db/tree';
import * as repo from '../../core/db/repo';
import { formatDate } from '../../core/util/id';
import { Segmented, TagsField, TextInput, Toggle } from '../../ui/fields';
import { MarkdownField } from '../../ui/Markdown';
import { useFeedback } from '../../ui/feedback';
import { go } from '../../app/route';
import { AssessmentsSection, AttachmentsSection, LinksSection, ObjectivesSection, SourcesSection, StructureSection } from './sections';

const STATUS_OPTS = (Object.keys(STATUS_LABEL) as ContentStatus[]).map((s) => ({ value: s, label: STATUS_LABEL[s] }));

export function NodeEditor({ node, cur }: { node: SkillNode; cur: Curriculum }) {
  const { act } = useFeedback();
  const path = ancestorPath(node.id, cur.byId);
  const depth = path.length - 1;
  const hue = cur.hueOf(node.id);
  const children = cur.kids.get(node.id) ?? [];
  const save = (patch: repo.NodePatch) => act(() => repo.updateNode(node.id, patch));

  const addChild = async () => {
    const n = await act(() => repo.createNode({ parentId: node.id, title: depth === 0 ? 'Nuova competenza' : 'Nuova sottocompetenza' }));
    if (n) go('curriculum', n.id);
  };

  return (
    <div>
      <div className="card" style={{ borderTop: `3px solid hsl(${hue} 45% 55%)` }}>
        <div className="crumbs">
          <button className="btn ghost sm mobile-only" onClick={() => go('curriculum')} aria-label="Torna all'elenco">
            <ArrowLeft size={14} />
          </button>
          {path.slice(0, -1).map((a) => (
            <span key={a.id} className="row" style={{ gap: 6 }}>
              <a onClick={() => go('curriculum', a.id)}>{a.title}</a>›
            </span>
          ))}
          <span className="chip gold">{levelLabel(depth)}</span>
        </div>
        <TextInput className="input title-input" value={node.title} required ariaLabel="Titolo" onCommit={(title) => save({ title })} />
        <div className="row" style={{ marginTop: 8, gap: 12 }}>
          <Segmented value={node.status} options={STATUS_OPTS} onChange={(status) => save({ status })} />
          <Toggle
            on={node.timeCritical}
            onChange={(timeCritical) => save({ timeCritical })}
            label={
              <span className="row" style={{ gap: 4 }}>
                <Hourglass size={14} /> Tempo-critica
              </span>
            }
          />
        </div>
        <div style={{ marginTop: 10 }}>
          <TagsField tags={node.tags} onChange={(tags) => save({ tags })} />
        </div>
        <div style={{ marginTop: 12 }}>
          <MarkdownField label="Descrizione e note" value={node.description} rows={5} placeholder="Ambito, note personali, cosa include questa competenza…" onCommit={(description) => save({ description })} />
        </div>
        <div className="row" style={{ marginTop: 10, justifyContent: 'space-between' }}>
          <span className="faint">Modificato {formatDate(node.updatedAt)}</span>
          <button className="btn sm" onClick={addChild}>
            <Plus size={14} /> {depth === 0 ? 'Competenza' : 'Sottocompetenza'}
          </button>
        </div>
        {children.length > 0 && (
          <div className="row" style={{ marginTop: 10, gap: 6 }}>
            {children.map((c) => (
              <button key={c.id} className="chip" style={{ cursor: 'pointer' }} onClick={() => go('curriculum', c.id)}>
                <span className={`dot ${c.status}`} /> {c.title}
              </button>
            ))}
          </div>
        )}
      </div>

      <ObjectivesSection node={node} />
      <AssessmentsSection node={node} />
      <SourcesSection node={node} />
      <LinksSection node={node} cur={cur} />
      <AttachmentsSection node={node} />
      <StructureSection node={node} cur={cur} />
    </div>
  );
}
