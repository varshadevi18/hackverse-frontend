import React, { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Modal } from '../../components/ui/Modal';
import { Input } from '../../components/ui/Input';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../hooks/useToast';
import { Calendar, Users, Megaphone, UserCheck, BarChart3, Trash2, Edit3, Eye, UploadCloud, DownloadCloud } from 'lucide-react';
import { apiFetch } from '../../lib/api';

type LiteEvent = {
  id: string;
  title: string;
  theme: string;
  startDate: string;
  endDate: string;
  registrationDeadline: string;
  mode: 'online' | 'offline' | 'hybrid';
  location: string;
  maxTeamSize: number;
  organizerId: string;
  status: 'draft' | 'published' | 'ongoing' | 'completed';
  registrations: number;
  maxParticipants: number;
  bannerUrl?: string;
};

export const MyEvents: React.FC = () => {
  const { user } = useAuth();
  const { toast } = useToast();
  const [searchParams] = useSearchParams();
  const [events, setEvents] = useState<LiteEvent[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [editing, setEditing] = useState<LiteEvent | null>(null);
  const [editDraft, setEditDraft] = useState<Partial<LiteEvent>>({});

  const roleColor = useMemo(() => (user?.role === 'organizer' ? 'blue' : user?.role === 'judge' ? 'orange' : 'green') as const, [user?.role]);
  const [participantRegs, setParticipantRegs] = useState<Array<{ eventId: string; teamId?: string; eventTitle?: string }>>([]);
  const [participantLoading, setParticipantLoading] = useState(false);
  const storageKey = useMemo(() => `hv_events_${user?.id || 'anon'}`,[user?.id]);

  const load = () => {
    setIsLoading(true);
    try {
      const data = JSON.parse(localStorage.getItem(storageKey) || '[]');
      setEvents(data);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    load();
    const highlightId = searchParams.get('highlight');
    if (highlightId) {
      setTimeout(() => {
        const el = document.getElementById(`event-${highlightId}`);
        if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 200);
    }
  }, [storageKey]);

  const save = (updated: LiteEvent[]) => {
    localStorage.setItem(storageKey, JSON.stringify(updated));
    setEvents(updated);
    // Signal other tabs to refresh discovery
    localStorage.setItem('hv_events_updated', String(Date.now()));
  };

  const togglePublish = (id: string) => {
    const updated = events.map(e => e.id === id ? { ...e, status: e.status === 'published' ? 'draft' : 'published' } : e);
    save(updated);
    toast.success('Status updated');
    // Seed demo submissions when publishing first time
    const target = updated.find(e => e.id === id);
    if (target && target.status === 'published') {
      seedDemoSubmissions(target.id, target.maxParticipants);
    }
  };

  const remove = (id: string) => {
    const updated = events.filter(e => e.id !== id);
    save(updated);
    toast.info('Event deleted');
    // cleanup related
    localStorage.removeItem(`hv_participants_${id}`);
    localStorage.removeItem(`hv_submissions_${id}`);
    const assignments = JSON.parse(localStorage.getItem('hv_assignments') || '[]').filter((a: any) => a.eventId !== id);
    localStorage.setItem('hv_assignments', JSON.stringify(assignments));
  };

  const openEdit = (ev: LiteEvent) => {
    setEditing(ev);
    setEditDraft({ title: ev.title, theme: ev.theme, mode: ev.mode, location: ev.location, startDate: ev.startDate, endDate: ev.endDate, registrationDeadline: ev.registrationDeadline, maxTeamSize: ev.maxTeamSize, maxParticipants: ev.maxParticipants });
  };

  const saveEdit = () => {
    if (!editing) return;
    const updated = events.map(e => e.id === editing.id ? { ...e, ...editDraft } as LiteEvent : e);
    save(updated);
    toast.success('Event updated');
    setEditing(null);
  };

  const seedDemoParticipants = (eventId: string) => {
    const count = Math.floor(Math.random() * 30) + 20;
    const participants = Array.from({ length: count }).map((_, i) => ({
      id: `${eventId}_p_${i+1}`,
      name: `Participant ${i+1}`,
      email: `user${i+1}@demo.com`,
      registeredAt: new Date().toISOString()
    }));
    localStorage.setItem(`hv_participants_${eventId}`, JSON.stringify(participants));
    const updated = events.map(e => e.id === eventId ? { ...e, registrations: participants.length } : e);
    save(updated);
    toast.info('Demo participants added');
  };

  const seedDemoSubmissions = (eventId: string, maxParticipants: number) => {
    const num = Math.max(5, Math.floor((maxParticipants || 100) * 0.2));
    const subs = Array.from({ length: num }).map((_, i) => ({
      id: `${eventId}_s_${i+1}`,
      teamId: `${eventId}_team_${i+1}`,
      eventId,
      roundId: 'round-1',
      title: `Project ${i+1}`,
      description: 'Demo submission for review',
      githubUrl: '',
      demoUrl: '',
      videoUrl: '',
      documents: [],
      submittedAt: new Date().toISOString(),
      status: 'submitted',
      scores: [],
      feedback: []
    }));
    localStorage.setItem(`hv_submissions_${eventId}`, JSON.stringify(subs));
  };
  // Participant: load registrations from backend (fallback to local)
  useEffect(() => {
    if (user?.role !== 'organizer') {
      (async () => {
        setParticipantLoading(true);
        try {
          const regs = await apiFetch<any[]>(`/api/registrations`);
          const mapped = (regs || []).map(r => ({
            eventId: r.event?.id || r.eventId,
            teamId: r.team?.id,
            eventTitle: r.event?.name || r.event?.title || 'Event'
          }));
          // Enrich with local teams if teamId missing
          try {
            const localTeams: Array<{ id: string; eventId: string }> = JSON.parse(localStorage.getItem(`hv_myteams_${user?.id}`) || '[]');
            const enriched = mapped.map(reg => reg.teamId ? reg : ({
              ...reg,
              teamId: localTeams.find(t => t.eventId === reg.eventId)?.id
            }));
            setParticipantRegs(enriched);
          } catch {
            setParticipantRegs(mapped);
          }
        } catch {
          // Fallback: local storage
          const localRegs: Array<{ eventId: string; teamId?: string; eventTitle?: string }> = JSON.parse(localStorage.getItem(`hv_regs_${user?.id}`) || '[]');
          // Also enrich local regs with local teams in case teamId missing
          try {
            const localTeams: Array<{ id: string; eventId: string }> = JSON.parse(localStorage.getItem(`hv_myteams_${user?.id}`) || '[]');
            const enriched = localRegs.map(reg => reg.teamId ? reg : ({
              ...reg,
              teamId: localTeams.find(t => t.eventId === reg.eventId)?.id
            }));
            setParticipantRegs(enriched);
          } catch {
            setParticipantRegs(localRegs);
          }
        } finally {
          setParticipantLoading(false);
        }
      })();
    }
  }, [user?.id, user?.role]);

  if (isLoading) {
    return (
      <div className="p-6"><div className="w-16 h-16 border-4 border-neon-blue/30 border-t-neon-blue rounded-full animate-spin mx-auto" /></div>
    );
  }

  // Participant view: show teams/registrations instead of create event CTA
  if (user?.role !== 'organizer') {
    return (
      <div className="p-6 space-y-6">
        <h1 className="text-2xl font-orbitron font-bold">My Events</h1>
        {participantLoading ? (
          <Card roleColor={roleColor}><div className="w-16 h-16 border-4 border-neon-green/30 border-t-neon-green rounded-full animate-spin" /></Card>
        ) : participantRegs.length === 0 ? (
          <Card roleColor={roleColor}>
            <p className="text-gray-400">No registrations yet. Discover and join events.</p>
            <Link to="/dashboard/events"><Button className="mt-4" roleColor={roleColor}>Discover Events</Button></Link>
          </Card>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {participantRegs.map((r) => (
              <Card key={r.eventId} roleColor={roleColor} className="space-y-2" hover>
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-xl font-bold">{r.eventTitle || 'Event'}</h3>
                    <p className="text-neon-green text-sm">Registered</p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2 pt-2">
                  {r.teamId ? (
                    <Link to={`/dashboard/teams?team=${r.teamId}`}>
                      <Button variant="outline" size="sm" roleColor={roleColor}>View Team</Button>
                    </Link>
                  ) : (
                    <>
                      <Link to={`/dashboard/teams?action=create&event=${r.eventId}`}>
                        <Button variant="outline" size="sm" roleColor={roleColor}>Create Team</Button>
                      </Link>
                      <Link to={`/dashboard/teams?action=join`}>
                        <Button variant="outline" size="sm" roleColor={roleColor}>Join Team</Button>
                      </Link>
                    </>
                  )}
                  <Link to={`/events/${r.eventId}`}>
                    <Button variant="outline" size="sm" roleColor={roleColor}>Event Details</Button>
                  </Link>
                </div>
              </Card>
            ))}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-orbitron font-bold">My Events</h1>
        <Link to="/dashboard/create-event"><Button roleColor={roleColor}>Create Event</Button></Link>
      </div>

      {events.length === 0 ? (
        <Card roleColor={roleColor}>
          <p className="text-gray-400">No events yet. Create your first event.</p>
        </Card>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {events.map((ev) => (
            <Card key={ev.id} roleColor={roleColor} className="space-y-4" hover>
              <div id={`event-${ev.id}`} className="flex items-start justify-between">
                <div>
                  <h3 className="text-xl font-bold">{ev.title}</h3>
                  <p className="text-neon-blue text-sm">{ev.theme}</p>
                </div>
                <span className={`px-2 py-1 rounded text-xs ${ev.status === 'published' ? 'bg-blue-500/20 text-blue-400' : 'bg-gray-500/20 text-gray-400'}`}>{ev.status}</span>
              </div>

              <div className="grid grid-cols-2 gap-3 text-sm text-gray-400">
                <div className="flex items-center"><Calendar className="w-4 h-4 mr-2 text-neon-blue" /> {new Date(ev.startDate).toLocaleDateString()}</div>
                <div className="flex items-center"><Users className="w-4 h-4 mr-2 text-neon-green" /> {ev.registrations}/{ev.maxParticipants}</div>
              </div>

              <div className="flex flex-wrap gap-2">
                <Link to={`/events/${ev.id}`}>
                  <Button variant="outline" size="sm" roleColor={roleColor}><Eye className="w-4 h-4" /> Preview</Button>
                </Link>
                <Button variant="outline" size="sm" roleColor={roleColor} onClick={() => openEdit(ev)}><Edit3 className="w-4 h-4" /> Edit</Button>
                <Button variant="outline" size="sm" roleColor={roleColor} onClick={() => togglePublish(ev.id)}>
                  {ev.status === 'published' ? (<><DownloadCloud className="w-4 h-4" /> Unpublish</>) : (<><UploadCloud className="w-4 h-4" /> Publish</>)}
                </Button>
                <Link to={`/dashboard/participants?event=${ev.id}`}>
                  <Button variant="outline" size="sm" roleColor={roleColor}><Users className="w-4 h-4" /> Participants</Button>
                </Link>
                <Link to={`/dashboard/judges?event=${ev.id}`}>
                  <Button variant="outline" size="sm" roleColor={roleColor}><UserCheck className="w-4 h-4" /> Judges</Button>
                </Link>
                <Link to={`/dashboard/announcements?event=${ev.id}`}>
                  <Button variant="outline" size="sm" roleColor={roleColor}><Megaphone className="w-4 h-4" /> Announcements</Button>
                </Link>
                <Link to={`/dashboard/analytics?event=${ev.id}`}>
                  <Button variant="outline" size="sm" roleColor={roleColor}><BarChart3 className="w-4 h-4" /> Analytics</Button>
                </Link>
                <Button variant="outline" size="sm" className="border-red-500 text-red-400 hover:bg-red-500 hover:text-white" onClick={() => remove(ev.id)}>
                  <Trash2 className="w-4 h-4" /> Delete
                </Button>
                <Button variant="ghost" size="sm" roleColor={roleColor} onClick={() => seedDemoParticipants(ev.id)}>Seed Demo Participants</Button>
              </div>
            </Card>
          ))}
        </div>
      )}

      <Modal isOpen={!!editing} onClose={() => setEditing(null)} title="Edit Event" roleColor={roleColor}>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Input label="Title" value={editDraft.title || ''} onChange={(e) => setEditDraft(s => ({ ...s, title: e.target.value }))} roleColor={roleColor} />
          <Input label="Theme" value={editDraft.theme || ''} onChange={(e) => setEditDraft(s => ({ ...s, theme: e.target.value }))} roleColor={roleColor} />
          <div className="space-y-2">
            <label className="block text-sm font-medium text-gray-300">Mode</label>
            <select value={editDraft.mode || 'hybrid'} onChange={(e) => setEditDraft(s => ({ ...s, mode: e.target.value as any }))} className="neon-input w-full px-4 py-2.5 text-white rounded-lg">
              <option value="online">Online</option>
              <option value="offline">In-Person</option>
              <option value="hybrid">Hybrid</option>
            </select>
          </div>
          <Input label="Location" value={editDraft.location || ''} onChange={(e) => setEditDraft(s => ({ ...s, location: e.target.value }))} roleColor={roleColor} />
          <Input label="Start" type="datetime-local" value={editDraft.startDate || ''} onChange={(e) => setEditDraft(s => ({ ...s, startDate: e.target.value }))} roleColor={roleColor} />
          <Input label="End" type="datetime-local" value={editDraft.endDate || ''} onChange={(e) => setEditDraft(s => ({ ...s, endDate: e.target.value }))} roleColor={roleColor} />
          <Input label="Reg. Deadline" type="datetime-local" value={editDraft.registrationDeadline || ''} onChange={(e) => setEditDraft(s => ({ ...s, registrationDeadline: e.target.value }))} roleColor={roleColor} />
          <Input label="Max Team Size" type="number" value={(editDraft.maxTeamSize as any) || 4} onChange={(e) => setEditDraft(s => ({ ...s, maxTeamSize: Number(e.target.value) }))} roleColor={roleColor} />
          <Input label="Max Participants" type="number" value={(editDraft.maxParticipants as any) || 100} onChange={(e) => setEditDraft(s => ({ ...s, maxParticipants: Number(e.target.value) }))} roleColor={roleColor} />
        </div>
        <div className="flex justify-end gap-3 mt-6">
          <Button variant="outline" roleColor={roleColor} onClick={() => setEditing(null)}>Cancel</Button>
          <Button roleColor={roleColor} onClick={saveEdit}>Save</Button>
        </div>
      </Modal>
    </div>
  );
};

export default MyEvents;



