import { NodeTree } from './NodeTree';
import { NodeEditor } from './NodeEditor';
import { useCurriculum } from './useCurriculum';
import * as repo from '../../core/db/repo';
import { useFeedback } from '../../ui/feedback';
import { go } from '../../app/route';

export function CurriculumPage({ selectedId }: { selectedId: string | null }) {
  const cur = useCurriculum();
  const { act } = useFeedback();
  const selected = selectedId ? cur.byId.get(selectedId) : undefined;

  const addRoot = async () => {
    const n = await act(() => repo.createNode({ parentId: null, title: 'Nuova disciplina' }));
    if (n) go('curriculum', n.id);
  };

  return (
    <div className="page">
      <div className="page-head">
        <h1>Struttura</h1>
        <span className="grow" />
        <span className="faint">Editor completo: struttura, obiettivi, verifiche, fonti e allegati</span>
      </div>
      <div className={`split ${selected ? 'has-sel' : ''}`}>
        <NodeTree cur={cur} selectedId={selectedId} onAddRoot={addRoot} />
        <div className="editor-col">
          {selected ? (
            <NodeEditor key={selected.id} node={selected} cur={cur} />
          ) : (
            <div className="card empty">
              {cur.loading ? 'Caricamento…' : selectedId ? 'Nodo non trovato (forse eliminato).' : 'Seleziona una disciplina o competenza a sinistra.'}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
