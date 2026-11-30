import React, { useState } from 'react';
import { apiRequest } from '../../shared/apiClient';
import { ApiEnvelope } from '../../shared/types';

export const SearchView: React.FC = () => {
  const [results, setResults] = useState<Array<{ hub: { hubId: string; name: string }; availableVehicles: number; freeSlots: number; freePorts: number }>>([]);
  const [error, setError] = useState('');

  const handleSearch = async () => {
    try {
      setError('');
      const res = await apiRequest<ApiEnvelope<typeof results>>('/search/hubs', {
        method: 'POST',
        body: JSON.stringify({
          origin: { latitude: 10.8785, longitude: 106.8062 },
          destination: { latitude: 10.8669, longitude: 106.8016 },
          filters: { hasVehicle: false },
          sortBy: 'DISTANCE',
        }),
      });
      setResults(res.data ?? []);
    } catch (err) {
      setError((err as Error).message);
    }
  };

  return (
    <section className="p-4 border rounded-lg bg-white shadow-sm">
      <div className="flex items-center justify-between mb-3">
        <h2 className="text-lg font-semibold">Search Hubs, Vehicles & Ports</h2>
        <button onClick={handleSearch} className="px-3 py-1.5 bg-blue-600 text-white rounded">
          Search VNU-HCM Hubs
        </button>
      </div>
      {error && <p className="text-sm text-red-600">{error}</p>}
      <ul className="space-y-2 text-sm">
        {results.map((r) => (
          <li key={r.hub.hubId} className="p-2 border rounded flex justify-between">
            <span className="font-medium">{r.hub.name}</span>
            <span>
              Vehicles: {r.availableVehicles} | Slots: {r.freeSlots} | Ports: {r.freePorts}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
};
