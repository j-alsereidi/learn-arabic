import React, { useState } from 'react';
import { Check, Layers, Pencil, Trash2, X } from 'lucide-react';

const API = process.env.REACT_APP_API_URL || '';

export function KnownSwitch({ known, onChange, disabled }) {
  return <div className="nav-track my-3">
    {[true, false].map(value => <button key={String(value)} disabled={disabled || known === value}
      aria-pressed={known === value} onClick={() => onChange(value)}
      className={`flex-1 min-h-11 rounded-md inline-flex justify-center items-center gap-2 font-medium text-sm transition-colors ${known !== value ? 'text-muted' : value ? 'bg-ink text-paper' : 'bg-miss/10 text-miss ring-1 ring-inset ring-miss'}`}>
      {value ? <Check size={16} /> : <X size={16} />}{value ? 'Known' : 'Unknown'}
    </button>)}
  </div>;
}

export default function DeckCards({ cards = [], onChange, disabled }) {
  const [edit, setEdit] = useState(null);
  const [remove, setRemove] = useState(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const save = async (id, deleting) => {
    setSaving(true);
    setError('');
    try {
      const r = await fetch(API + '/api/' + (deleting ? 'delete' : 'update') + '-sentence/' + id, deleting
        ? { method: 'DELETE' }
        : { method: 'PUT', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ plaintext: edit.ar.trim(), translation: edit.en.trim() }) });
      if (!r.ok) throw new Error();
      setEdit(null);
      setRemove(null);
      await onChange({ changedId: id, deleted: deleting });
    } catch { setError('Couldn’t save. Try again.'); }
    finally { setSaving(false); }
  };
  return <section aria-label="Cards in deck" onKeyDown={e => e.stopPropagation()}>
    <h3 className="flex items-center gap-2 text-sm font-semibold mb-2"><Layers size={16}/>In deck <span className="tabular-nums text-signal">{cards.length}</span></h3>
    {cards.map(card => <div key={card.id} className="rounded-lg border border-line bg-surface p-3 mb-2">
      {edit?.id === card.id ? <form className="grid gap-2" onSubmit={e => { e.preventDefault(); save(card.id, false); }}>
        <textarea aria-label="Arabic sentence" dir="rtl" className="field font-arabic text-xl" value={edit.ar} onChange={e => setEdit({ ...edit, ar: e.target.value })}/>
        <textarea aria-label="Translation" className="field" value={edit.en} onChange={e => setEdit({ ...edit, en: e.target.value })}/>
        <div className="flex justify-end gap-2">
          <button type="button" disabled={saving} className="btn-line" onClick={() => setEdit(null)}>Cancel</button>
          <button disabled={saving || !edit.ar.trim() || !edit.en.trim()} className="btn-primary">Save</button>
        </div>
      </form> : <>
        <p dir="rtl" lang="ar" className="font-arabic text-[23px] leading-relaxed break-words">{card.ar}</p>
        <div className="flex gap-1 items-center">
          <p className="text-sm flex-1 min-w-0 break-words text-body">{card.en}</p>
          {remove === card.id ? <>
            <button className="icon-btn" disabled={saving} aria-label="Cancel deletion" onClick={() => setRemove(null)}><X size={18}/></button>
            <button className="btn-danger px-3" disabled={saving} onClick={() => save(card.id, true)}>Delete</button>
          </> : <>
            <button className="icon-btn" disabled={disabled || saving} aria-label="Edit card" onClick={() => { setRemove(null); setEdit(card); }}><Pencil size={17}/></button>
            <button className="icon-btn" disabled={disabled || saving} aria-label="Delete card" onClick={() => { setEdit(null); setRemove(card.id); }}><Trash2 size={17}/></button>
          </>}
        </div>
      </>}
    </div>)}
    {error && <p role="alert" className="text-danger">{error}</p>}
  </section>;
}
