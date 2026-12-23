'use client';
import Link from 'next/link';
import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { IconCheck, IconChevronLeft, IconWhatsapp } from '@/components/Icons';
import { useToast } from '@/components/Toast';
import { TEMPLATES, fillTemplate, loadCustom, markSent, saveCustom, sentIds, textKey, type Template } from '@/lib/campaigns';
import { addDays, todayAR } from '@/lib/format';
import { whatsappUrl } from '@/lib/links';
import { supabase } from '@/lib/supabase/client';
import type { Client } from '@/lib/types';

interface Row extends Client {
  bookings: { date: string; status: string; service_name: string }[];
}

interface Person {
  id: string;
  name: string;
  phone: string | null;
  lastService: string | null;
  lastDate: string | null;
  upcoming: boolean;
}

type Filter = 'todas' | 'ultimo-anio' | 'sin-proximo' | 'hace-tiempo';
const FILTERS: { id: Filter; label: string }[] = [
  { id: 'todas', label: 'Todas' },
  { id: 'ultimo-anio', label: 'Vinieron este año' },
  { id: 'sin-proximo', label: 'Sin turno próximo' },
  { id: 'hace-tiempo', label: 'Hace +6 meses' },
];

function Composer() {
  const params = useSearchParams();
  const only = params.get('para');
  const toast = useToast();
  const today = todayAR();

  const [people, setPeople] = useState<Person[]>([]);
  const [loading, setLoading] = useState(true);
  const [custom, setCustom] = useState<Template[]>([]);
  const [templateId, setTemplateId] = useState(TEMPLATES[0].id);
  const [text, setText] = useState(TEMPLATES[0].text);
  const [filter, setFilter] = useState<Filter>('todas');
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [sent, setSent] = useState<string[]>([]);
  const [newName, setNewName] = useState('');
  const box = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    setCustom(loadCustom());
    supabase()
      .from('clients')
      .select('*, bookings(date, status, service_name)')
      .order('name')
      .then(({ data }) => {
        const list = ((data ?? []) as Row[]).map((c) => {
          const valid = c.bookings.filter((b) => b.status !== 'cancelada' && b.status !== 'consulta');
          const past = valid.filter((b) => b.date <= today).sort((a, b) => a.date.localeCompare(b.date));
          const last = past.at(-1) ?? null;
          return {
            id: c.id,
            name: c.name,
            phone: c.phone,
            lastService: last?.service_name ?? null,
            lastDate: last?.date ?? null,
            upcoming: valid.some((b) => b.date > today),
          };
        });
        setPeople(list);
        if (only) setSelected(new Set(list.filter((p) => p.id === only && p.phone).map((p) => p.id)));
        setLoading(false);
      });
  }, [only, today]);

  const key = textKey(text);
  useEffect(() => setSent(sentIds(key)), [key]);

  const all = [...TEMPLATES.slice(0, -1), ...custom, TEMPLATES.at(-1)!];

  function pick(t: Template) {
    setTemplateId(t.id);
    setText(t.text);
  }

  function insert(token: string) {
    const el = box.current;
    if (!el) return setText(text + token);
    const start = el.selectionStart ?? text.length;
    const end = el.selectionEnd ?? text.length;
    const next = text.slice(0, start) + token + text.slice(end);
    setText(next);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(start + token.length, start + token.length);
    });
  }

  function saveTemplate() {
    const title = newName.trim();
    if (!title) return toast('Ponele un nombre a la plantilla');
    const t: Template = { id: `c-${Date.now()}`, title, occasion: 'Creada por vos', text, custom: true };
    const list = [...custom, t];
    setCustom(list);
    saveCustom(list);
    setTemplateId(t.id);
    setNewName('');
    toast('Plantilla guardada');
  }

  function removeTemplate(id: string) {
    const list = custom.filter((t) => t.id !== id);
    setCustom(list);
    saveCustom(list);
    if (templateId === id) pick(TEMPLATES[0]);
  }

  const sixMonthsAgo = addDays(today, -182);
  const yearAgo = addDays(today, -365);
  const visible = useMemo(() => {
    return people.filter((p) => {
      if (filter === 'ultimo-anio') return !!p.lastDate && p.lastDate >= yearAgo;
      if (filter === 'sin-proximo') return !p.upcoming;
      if (filter === 'hace-tiempo') return !!p.lastDate && p.lastDate < sixMonthsAgo && !p.upcoming;
      return true;
    });
  }, [people, filter, yearAgo, sixMonthsAgo]);

  const withPhone = visible.filter((p) => p.phone);
  const allChecked = withPhone.length > 0 && withPhone.every((p) => selected.has(p.id));
  const queue = people.filter((p) => selected.has(p.id) && p.phone);
  const doneCount = queue.filter((p) => sent.includes(p.id)).length;
  const preview = queue[0] ?? withPhone[0] ?? { name: 'Sofía', lastService: 'Maquillaje social' };

  function toggle(id: string) {
    const next = new Set(selected);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setSelected(next);
  }

  function toggleAll() {
    const next = new Set(selected);
    if (allChecked) withPhone.forEach((p) => next.delete(p.id));
    else withPhone.forEach((p) => next.add(p.id));
    setSelected(next);
  }

  function onSend(id: string) {
    markSent(key, id);
    setSent((s) => (s.includes(id) ? s : [...s, id]));
  }

  return (
    <div className="grid" style={{ gap: 22 }}>
      <div className="topbar" style={{ marginBottom: 0 }}>
        <Link href="/clientas" className="chip"><IconChevronLeft /> Clientas</Link>
      </div>
      <div className="page-head" style={{ marginBottom: 0 }}>
        <h1>Enviar <em>mensaje</em><span className="h1-sub">Uno para todas, o personalizado.</span></h1>
      </div>

      <section className="card">
        <div className="section-head"><h2 style={{ margin: 0 }}>1 · El <em>mensaje</em></h2></div>
        <div className="seg" style={{ margin: '10px 0 14px' }}>
          {all.map((t) => (
            <button key={t.id} type="button" className={templateId === t.id ? 'on' : ''} onClick={() => pick(t)}>{t.title}</button>
          ))}
        </div>
        <div className="field">
          <label htmlFor="msg">Texto · {all.find((t) => t.id === templateId)?.occasion ?? 'Editado'}</label>
          <textarea id="msg" ref={box} className="textarea" style={{ minHeight: 130 }} value={text} onChange={(e) => setText(e.target.value)} />
        </div>
        <div className="row-wrap" style={{ marginTop: 10 }}>
          <button type="button" className="btn btn-soft btn-sm" onClick={() => insert('{nombre}')}>+ nombre</button>
          <button type="button" className="btn btn-soft btn-sm" onClick={() => insert('{servicio}')}>+ último servicio</button>
        </div>
        <div className="alert" style={{ background: 'var(--blush)', marginTop: 14 }}>
          <div className="tiny muted" style={{ marginBottom: 4 }}>Así le llega a {preview.name.split(' ')[0]}:</div>
          <div style={{ whiteSpace: 'pre-wrap' }}>{fillTemplate(text, preview)}</div>
        </div>
        <div className="row-wrap" style={{ marginTop: 14, alignItems: 'center' }}>
          <input className="input" style={{ flex: '1 1 200px' }} placeholder="Nombre para guardarla como plantilla" value={newName} onChange={(e) => setNewName(e.target.value)} />
          <button type="button" className="btn btn-ghost" onClick={saveTemplate}>Guardar plantilla</button>
          {custom.some((t) => t.id === templateId) && (
            <button type="button" className="btn btn-danger btn-sm" onClick={() => removeTemplate(templateId)}>Borrar esta plantilla</button>
          )}
        </div>
      </section>

      <section className="card">
        <div className="section-head">
          <h2 style={{ margin: 0 }}>2 · ¿A <em>quiénes</em>?</h2>
          <span className="tiny muted">{selected.size} elegidas</span>
        </div>
        <div className="seg" style={{ margin: '10px 0 6px' }}>
          {FILTERS.map((f) => (
            <button key={f.id} type="button" className={filter === f.id ? 'on' : ''} onClick={() => setFilter(f.id)}>{f.label}</button>
          ))}
        </div>
        {loading ? (
          <p className="empty">Cargando…</p>
        ) : visible.length === 0 ? (
          <p className="empty">No hay clientas con este filtro.</p>
        ) : (
          <>
            <label className="check" style={{ padding: '10px 0' }}>
              <input type="checkbox" checked={allChecked} onChange={toggleAll} /> Elegir todas las de la lista ({withPhone.length})
            </label>
            <ul className="list">
              {visible.map((p) => (
                <li key={p.id}>
                  <label className="item" style={{ cursor: p.phone ? 'pointer' : 'default', opacity: p.phone ? 1 : 0.5 }}>
                    <input type="checkbox" disabled={!p.phone} checked={selected.has(p.id)} onChange={() => toggle(p.id)} style={{ width: 20, height: 20 }} />
                    <span className="item-main">
                      <span className="item-title ellipsis" style={{ display: 'block' }}>{p.name}</span>
                      <span className="muted small ellipsis" style={{ display: 'block' }}>
                        {!p.phone ? 'Sin WhatsApp cargado' : p.lastService ? `${p.lastService} · ${p.lastDate!.split('-').reverse().join('/')}` : 'Todavía sin servicios'}
                        {p.upcoming ? ' · tiene turno próximo' : ''}
                      </span>
                    </span>
                  </label>
                </li>
              ))}
            </ul>
          </>
        )}
      </section>

      <section className="card">
        <div className="section-head">
          <h2 style={{ margin: 0 }}>3 · <em>Enviar</em></h2>
          {queue.length > 0 && <span className="tiny muted">{doneCount} de {queue.length} enviados</span>}
        </div>
        <p className="muted small" style={{ margin: '6px 0 4px' }}>
          Se abre WhatsApp con el mensaje listo para cada clienta: tocás enviar y volvés acá para la siguiente.
        </p>
        {queue.length === 0 ? (
          <p className="empty">Elegí al menos una clienta en el paso 2.</p>
        ) : (
          <ul className="list">
            {queue.map((p) => {
              const done = sent.includes(p.id);
              const url = whatsappUrl(p.phone, fillTemplate(text, p));
              return (
                <li key={p.id} className="item">
                  <div className="item-main">
                    <div className="item-title ellipsis">{p.name}</div>
                    <div className="muted small">{done ? 'Enviado ✓' : 'Pendiente'}</div>
                  </div>
                  {url && (
                    <a className={`btn btn-sm ${done ? 'btn-ghost' : 'btn-wa'}`} href={url} target="_blank" rel="noreferrer" onClick={() => onSend(p.id)}>
                      {done ? <IconCheck /> : <IconWhatsapp />} {done ? 'Reenviar' : 'Enviar'}
                    </a>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}

export default function MessagePage() {
  return (
    <Suspense fallback={<p className="empty">Cargando…</p>}>
      <Composer />
    </Suspense>
  );
}
