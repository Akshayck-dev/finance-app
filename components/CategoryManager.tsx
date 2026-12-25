'use client';
import { useState } from 'react';
import { createClient } from '../lib/supabase/client';
import type { Category } from '../lib/types';

const ICONS = ['🛒','🍽️','🚌','⛽','🏠','💡','📱','🛍️','❤️','📚','🎬','✈️','👪','🔁','🧾','💼','💰','🎁','🐶','⚽','💊','🎓','•'];
const COLORS = ['#22c55e','#f97316','#3b82f6','#eab308','#8b5cf6','#facc15','#06b6d4','#ec4899','#ef4444','#6366f1','#a855f7','#14b8a6','#f59e0b','#64748b','#78716c','#94a3b8'];

// Category editor: add, rename, change icon/color, archive/unarchive.
// Archived categories keep their history but disappear from Quick Add.
export default function CategoryManager({ categories }: { categories: Category[] }) {
  const [name, setName] = useState('');
  const [kind, setKind] = useState<'expense' | 'income'>('expense');
  const [icon, setIcon] = useState('•');
  const [color, setColor] = useState('#94a3b8');
  const [editing, setEditing] = useState<Category | null>(null);
  const [editName, setEditName] = useState('');
  const [editIcon, setEditIcon] = useState('•');
  const [editColor, setEditColor] = useState('#94a3b8');
  const [msg, setMsg] = useState('');

  async function add() {
    const s = createClient(); if (!s) return;
    if (!name.trim()) { setMsg('Enter a category name.'); return; }
    const { data: { user } } = await s.auth.getUser(); if (!user) return;
    const { error } = await s.from('categories').insert({ user_id: user.id, name: name.trim(), icon, color, kind });
    if (error) setMsg(error.message); else { setName(''); location.reload(); }
  }
  async function saveEdit(c: Category) {
    const s = createClient(); if (!s) return;
    if (!editName.trim()) { setMsg('Enter a category name.'); return; }
    const { error } = await s.from('categories').update({ name: editName.trim(), icon: editIcon, color: editColor }).eq('id', c.id);
    if (error) setMsg(error.message); else location.reload();
  }
  async function toggleArchive(c: Category) {
    const s = createClient(); if (!s) return;
    const { error } = await s.from('categories').update({ archived: !c.archived }).eq('id', c.id);
    if (error) setMsg(error.message); else location.reload();
  }
  return (<div className="space-y-3">
    <div className="space-y-2">
      <input placeholder="New category name — e.g. Pet care" value={name} onChange={(e) => setName(e.target.value)} />
      <div className="grid grid-cols-2 gap-2">
        <select value={kind} onChange={(e) => setKind(e.target.value as 'expense' | 'income')}><option value="expense">Expense</option><option value="income">Income</option></select>
        <select value={icon} onChange={(e) => setIcon(e.target.value)}>{ICONS.map((i) => (<option key={i} value={i}>{i}</option>))}</select>
      </div>
      <div className="flex flex-wrap gap-2">{COLORS.map((c) => (<button key={c} aria-label={c} onClick={() => setColor(c)} className={`w-8 h-8 rounded-full ${color === c ? 'ring-2 ring-offset-2 ring-slate-900 dark:ring-white' : ''}`} style={{ background: c }} />))}</div>
      {msg && <p className="text-red-600 text-sm">{msg}</p>}
      <button onClick={add} className="btn-primary">Add category</button>
    </div>
    <div className="flex flex-wrap gap-2">
      {categories.map((c) => (
        <span key={c.id} className={`px-2 py-1 rounded-full text-xs text-white ${c.archived ? 'opacity-40 line-through' : ''}`} style={{ background: c.color }}>
          {c.icon} {c.name}
          <button className="ml-2 underline" onClick={() => { setEditing(editing?.id === c.id ? null : c); setEditName(c.name); setEditIcon(c.icon); setEditColor(c.color); }}>Edit</button>
          <button className="ml-1 underline" onClick={() => toggleArchive(c)}>{c.archived ? 'Restore' : 'Archive'}</button>
        </span>
      ))}
    </div>
    {editing && (<div className="card space-y-2">
      <b>Edit “{editing.name}”</b>
      <input value={editName} onChange={(e) => setEditName(e.target.value)} />
      <div className="grid grid-cols-2 gap-2">
        <select value={editIcon} onChange={(e) => setEditIcon(e.target.value)}>{ICONS.map((i) => (<option key={i} value={i}>{i}</option>))}</select>
        <select value={editColor} onChange={(e) => setEditColor(e.target.value)}>{COLORS.map((c) => (<option key={c} value={c}>{c}</option>))}</select>
      </div>
      <button onClick={() => saveEdit(editing)} className="btn-primary">Save category</button>
    </div>)}
  </div>);
}
