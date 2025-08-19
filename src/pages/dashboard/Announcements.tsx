import React, { useEffect, useMemo, useState } from 'react';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { useAuth } from '../../contexts/AuthContext';
import { Megaphone } from 'lucide-react';
import { apiFetch } from '../../lib/api';

type Ann = { id: string; title: string; content: string; createdAt: string; eventId?: string; author: string };

export const Announcements: React.FC = () => {
  const { user } = useAuth();
  const roleColor = useMemo(() => (user?.role === 'judge' ? 'orange' : user?.role === 'organizer' ? 'blue' : 'green') as const, [user?.role]);
  const [eventId, setEventId] = useState('');
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [items, setItems] = useState<Ann[]>([]);
  const [registeredEventIds, setRegisteredEventIds] = useState<string[]>([]);
  const [registeredEvents, setRegisteredEvents] = useState<Array<{ id: string; title: string }>>([]);

  const load = async () => {
    try {
      const qs = eventId ? `?eventId=${encodeURIComponent(eventId)}` : '';
      const list = await apiFetch<any[]>(`/api/announcements${qs}`);
      const mapped: Ann[] = (list || []).map((a: any) => ({ id: String(a._id || a.id), title: a.title, content: a.message, createdAt: a.createdAt, eventId: a.eventId, author: a.createdBy || 'Organizer' }));
      setItems(mapped);
      return;
    } catch {}
    const all: Ann[] = JSON.parse(localStorage.getItem('hv_announcements') || '[]');
    setItems(all.filter(a => !eventId || a.eventId === eventId));
  };

  useEffect(() => { load(); }, [eventId]);

  // Build the list of event IDs the current user is registered to
  useEffect(() => {
    (async () => {
      if (!user || user.role !== 'participant') return;
      let apiIds: string[] = [];
      const idToTitle: Record<string, string> = {};
      try {
        const regs = await apiFetch<any[]>(`/api/registrations`);
        // Prefer user-scoped if available; otherwise use all
        const filtered = (regs || []).filter(r => (r.userId === user.id) || (r.user?.id === user.id));
        const source = filtered.length > 0 ? filtered : (regs || []);
        apiIds = source.map(r => r.event?.id || r.eventId).filter(Boolean);
        for (const r of source) {
          const eid = r.event?.id || r.eventId;
          const etitle = r.event?.name || r.event?.title;
          if (eid && etitle) idToTitle[eid] = etitle;
        }
      } catch {}
      // Fallback to local registration store
      let localRegIds: string[] = [];
      try {
        const localRegs: Array<{ eventId: string; eventTitle?: string }> = JSON.parse(localStorage.getItem(`hv_regs_${user.id}`) || '[]');
        localRegIds = localRegs.map(r => r.eventId);
        localRegs.forEach(r => { if (r.eventId && r.eventTitle) idToTitle[r.eventId] = r.eventTitle; });
      } catch {}
      // Derive from local teams as participation signal
      let teamEventIds: string[] = [];
      try {
        const localTeams: Array<{ eventId: string }> = JSON.parse(localStorage.getItem(`hv_myteams_${user.id}`) || '[]');
        teamEventIds = localTeams.map(t => t.eventId);
      } catch {}
      const merged = Array.from(new Set([...apiIds, ...localRegIds, ...teamEventIds]).values());
      setRegisteredEventIds(merged);

      // Fill missing titles from API or organizer local storage
      const unresolved = merged.filter(id => !idToTitle[id]);
      const resolvedPairs: Array<{ id: string; title: string }> = [];
      for (const id of unresolved) {
        let title: string | undefined;
        // Try local organizer stores
        try {
          for (let i = 0; i < localStorage.length; i++) {
            const key = localStorage.key(i) as string;
            if (key && key.startsWith('hv_events_')) {
              const list = JSON.parse(localStorage.getItem(key) || '[]');
              const ev = list.find((e: any) => e.id === id);
              if (ev) { title = ev.title; break; }
            }
          }
        } catch {}
        // Try API
        if (!title) {
          try {
            const e = await apiFetch<any>(`/api/events/${id}`);
            title = e?.name || e?.title;
          } catch {}
        }
        if (title) idToTitle[id] = title;
      }
      for (const id of merged) {
        resolvedPairs.push({ id, title: idToTitle[id] || id });
      }
      setRegisteredEvents(resolvedPairs);
    })();
  }, [user?.id, user?.role]);

  // When no specific event filter is set, show announcements from all registered events
  useEffect(() => {
    (async () => {
      if (user?.role !== 'participant' || eventId || registeredEventIds.length === 0) return;
      const all: Ann[] = [];
      // Try API first per event
      for (const eid of registeredEventIds) {
        try {
          const list = await apiFetch<any[]>(`/api/announcements?eventId=${encodeURIComponent(eid)}`);
          const mapped: Ann[] = (list || []).map((a: any) => ({ id: String(a._id || a.id), title: a.title, content: a.message, createdAt: a.createdAt, eventId: a.eventId, author: a.createdBy || 'Organizer' }));
          all.push(...mapped);
        } catch {}
      }
      // Fallback: from local stored announcements filtered by registered events
      if (all.length === 0) {
        try {
          const stored: Ann[] = JSON.parse(localStorage.getItem('hv_announcements') || '[]');
          const filtered = stored.filter(a => a.eventId && registeredEventIds.includes(a.eventId));
          all.push(...filtered);
        } catch {}
      }
      all.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      setItems(all);
    })();
  }, [user?.role, eventId, registeredEventIds]);

  const post = async () => {
    if (!title.trim() || !content.trim()) return;
    try {
      await apiFetch('/api/announcements', { method: 'POST', body: { eventId: eventId || undefined, title: title.trim(), message: content.trim() } });
      setTitle('');
      setContent('');
      await load();
    } catch {
      const newItem: Ann = { id: `${Date.now()}`, title: title.trim(), content: content.trim(), createdAt: new Date().toISOString(), eventId: eventId || undefined, author: user?.name || 'User' };
      const all: Ann[] = JSON.parse(localStorage.getItem('hv_announcements') || '[]');
      localStorage.setItem('hv_announcements', JSON.stringify([newItem, ...all]));
      setTitle('');
      setContent('');
      load();
    }
  };

  return (
    <div className="p-6 space-y-6">
      <h1 className="text-2xl font-orbitron font-bold">Announcements & Q&A</h1>

      <Card roleColor={roleColor}>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="block text-sm font-medium text-gray-300 mb-2">Filter by My Event</label>
            <select
              value={eventId}
              onChange={(e) => setEventId(e.target.value)}
              className="neon-input w-full px-4 py-2.5 text-white rounded-lg bg-black/90 focus:border-neon-green"
            >
              <option value="">All My Events</option>
              {registeredEvents.map(e => (
                <option key={e.id} value={e.id}>{e.title}</option>
              ))}
            </select>
          </div>
          <Input label="Filter by Event ID (optional)" value={eventId} onChange={(e) => setEventId(e.target.value)} placeholder="Event ID" roleColor={roleColor} />
        </div>
        {user?.role === 'participant' && (
          <p className="text-gray-400 text-sm mt-3">Showing announcements from all your registered events when no Event ID is selected.</p>
        )}
      </Card>

      {user?.role === 'organizer' && (
        <Card roleColor={roleColor}>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Input label="Title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Announcement title" roleColor={roleColor} />
            <Input label="Event ID (optional)" value={eventId} onChange={(e) => setEventId(e.target.value)} placeholder="Event ID" roleColor={roleColor} />
            <div className="md:col-span-2">
              <label className="block text-sm font-medium text-gray-300 mb-2">Content</label>
              <textarea className="neon-input w-full px-4 py-2.5 text-white rounded-lg h-28" value={content} onChange={(e) => setContent(e.target.value)} placeholder="Write your update..." />
            </div>
            <div className="md:col-span-2 flex justify-end">
              <Button onClick={post} roleColor={roleColor}><Megaphone className="w-4 h-4" /> Post</Button>
            </div>
          </div>
        </Card>
      )}

      <div className="space-y-4">
        {items.map((a) => (
          <Card key={a.id} roleColor={roleColor}>
            <div className="flex items-center justify-between mb-1">
              <div className="text-white font-semibold">{a.title}</div>
              <div className="text-xs text-gray-500">{new Date(a.createdAt).toLocaleString()}</div>
            </div>
            {a.eventId && <div className="text-xs text-neon-blue mb-2">Event: {a.eventId}</div>}
            <div className="text-gray-300 whitespace-pre-wrap">{a.content}</div>
            <div className="text-xs text-gray-500 mt-2">By {a.author}</div>
          </Card>
        ))}
      </div>
    </div>
  );
};

export default Announcements;



