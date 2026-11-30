import React from 'react';
import { useWebSocket } from '../../shared/useWebSocket';

export const NotificationView: React.FC = () => {
  const { events } = useWebSocket();

  return (
    <section className="p-4 border rounded-lg bg-white shadow-sm">
      <h2 className="text-lg font-semibold mb-2">Real-time Alerts & Charging Reminders</h2>
      {events.length === 0 ? (
        <p className="text-sm text-gray-500">No live notifications yet.</p>
      ) : (
        <ul className="space-y-1 text-sm">
          {events.map((evt, idx) => (
            <li key={idx} className="p-2 bg-gray-50 rounded border">
              <span className="font-medium">{evt.type}</span> — {evt.timestamp}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
};
