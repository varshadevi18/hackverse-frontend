import React, { useEffect, useMemo, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { useAuth } from '../../contexts/AuthContext';
import { Users, UserMinus, UserPlus, Search } from 'lucide-react';

type Participant = { id: string; name: string; email: string; registeredAt: string };

export const Participants: React.FC = () => {
  const { user } = useAuth();
  const roleColor = useMemo(() => (user?.role === 'organizer' ? 'blue' : user?.role === 'judge' ? 'orange' : 'green') as const, [user?.role]);
  const params = new URLSearchParams(useLocation().search);
  const [eventId, setEventId] = useState<string>(params.get('event') || '');
  const [participants, setParticipants] = useState<Participant[]>([]);
  const [filter, setFilter] = useState('');
  const [newEmail, setNewEmail] = useState('');

  useEffect(() => {
    if (!eventId) return;
    const data = JSON.parse(localStorage.getItem(`hv_participants_${eventId}`) || '[]');
    setParticipants(data);
  }, [eventId]);

  const addParticipant = () => {
    if (!eventId || !newEmail.trim()) return;
    const next = [...participants, { id: `${Date.now()}`, name: newEmail.split('@')[0], email: newEmail.trim(), registeredAt: new Date().toISOString() }];
    localStorage.setItem(`hv_participants_${eventId}`, JSON.stringify(next));
    setParticipants(next);
    setNewEmail('');
  };

  const removeParticipant = (id: string) => {
    const next = participants.filter(p => p.id !== id);
    localStorage.setItem(`hv_participants_${eventId}`, JSON.stringify(next));
    setParticipants(next);
  };

  const filtered = participants.filter(p => p.name.toLowerCase().includes(filter.toLowerCase()) || p.email.toLowerCase().includes(filter.toLowerCase()));

  return (
    <div className="p-6 space-y-6">
      <h1 className="text-2xl font-orbitron font-bold">Participants</h1>

      <Card roleColor={roleColor}>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <Input label="Event ID" value={eventId} onChange={(e) => setEventId(e.target.value)} placeholder="Paste an Event ID" roleColor={roleColor} />
          <Input label="Filter" value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Search name or email" icon={<Search className="w-4 h-4" />} roleColor={roleColor} />
          <div className="space-y-2">
            <label className="block text-sm font-medium text-gray-300">Quick Stats</label>
            <div className="flex items-center text-gray-400"><Users className="w-4 h-4 mr-2 text-neon-green" /> {participants.length} participants</div>
          </div>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mt-4">
          <Input label="Invite by email" value={newEmail} onChange={(e) => setNewEmail(e.target.value)} placeholder="email@example.com" roleColor={roleColor} />
          <div className="flex items-end">
            <Button onClick={addParticipant} roleColor={roleColor}><UserPlus className="w-4 h-4" /> Invite</Button>
          </div>
        </div>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {filtered.map((p) => (
          <Card key={p.id} roleColor={roleColor}>
            <div className="flex items-center justify-between">
              <div>
                <div className="text-white font-semibold">{p.name}</div>
                <div className="text-gray-400 text-sm">{p.email}</div>
                <div className="text-gray-500 text-xs">Joined {new Date(p.registeredAt).toLocaleString()}</div>
              </div>
              <Button variant="outline" roleColor={roleColor} onClick={() => removeParticipant(p.id)}>
                <UserMinus className="w-4 h-4" /> Remove
              </Button>
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
};

export default Participants;



