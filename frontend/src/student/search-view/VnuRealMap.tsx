import React, { useEffect, useRef } from 'react';
import L from 'leaflet';

export interface MapHubPin {
  hubId: string;
  name: string;
  availableVehicles: number;
  latitude: number;
  longitude: number;
}

interface VnuRealMapProps {
  hubs: MapHubPin[];
  userLocation?: { latitude: number; longitude: number; label?: string } | null;
  expanded: boolean;
  focusHubId?: string;
  onSelectHub?: (hubId: string) => void;
  onLocateMe?: () => void;
}

// Tọa độ GPS thực tế của 4 điểm tại Khu đô thị ĐHQG-HCM Thủ Đức
const VNU_CAMPUS_PINS: Record<string, [number, number]> = {
  HUB_KTX_B: [10.881757, 106.783073], // KTX Khu B 
  HUB_KTX_A: [10.877806, 106.805889], // KTX Khu A (Góc Tạ Quang Bửu - Lưu Hữu Phước)
  HUB_BK: [10.881817, 106.805537],    // ĐH Bách Khoa CS2 (Tạ Quang Bửu - Thomas Edison)
  HUB_METRO: [10.880313, 106.814790], // Ga Metro Suối Tiên - Bến xe Miền Đông mới (Xa lộ Hà Nội)
  KHTN_LinhTrung : [10.875624485269478, 106.79931574828005],
};

const FALLBACK_PINS: [number, number][] = [
  [10.881757, 106.783073],
  [10.877806, 106.805889],
  [10.8805, 106.8054],
  [10.8786, 106.8118],
];

function getHubCoordinates(hub: MapHubPin, index: number): [number, number] {
  return (
    VNU_CAMPUS_PINS[hub.hubId] ??
    (hub.latitude && hub.longitude
      ? [hub.latitude, hub.longitude]
      : FALLBACK_PINS[index % FALLBACK_PINS.length])
  );
}

export const VnuRealMap: React.FC<VnuRealMapProps> = ({
  hubs,
  userLocation,
  expanded,
  focusHubId,
  onSelectHub,
  onLocateMe,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [10.8792, 106.8035],
      zoom: 14,
      zoomControl: false,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap contributors',
    }).addTo(map);

    layerGroupRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    setTimeout(() => map.invalidateSize(), 200);

    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, []);

  useEffect(() => {
    setTimeout(() => {
      mapRef.current?.invalidateSize();
    }, 150);
  }, [expanded]);

  useEffect(() => {
    const map = mapRef.current;
    const focusIndex = hubs.findIndex((hub) => hub.hubId === focusHubId);
    if (!map || focusIndex < 0) return;

    map.setView(getHubCoordinates(hubs[focusIndex], focusIndex), 14, { animate: false });
  }, [focusHubId, hubs]);

  // Vẽ các Pin Hub + Chấm đỏ Vị trí hiện tại của người dùng
  useEffect(() => {
    const map = mapRef.current;
    const group = layerGroupRef.current;
    if (!map || !group) return;

    group.clearLayers();

    // 1. Vẽ các ghim Hub xanh dương
    hubs.forEach((h, idx) => {
      const coords = getHubCoordinates(h, idx);

      const shortName = h.name.replace(/^Hub\s+/i, '');
      const emoji = h.hubId.includes('METRO') ? '🚆' : h.hubId.includes('BK') ? '🎓' : '🛵';
      const isFocused = h.hubId === focusHubId;

      const icon = L.divIcon({
        className: 'vnu-hub-marker',
        html: `
          <div style="display:flex;flex-direction:column;align-items:center;cursor:${onSelectHub ? 'pointer' : 'default'};width:36px;">
            <div style="width:36px;height:36px;border-radius:9999px;background:${isFocused ? '#078450' : '#0052CC'};color:#fff;display:flex;align-items:center;justify-content:center;font-size:16px;border:2px solid #fff;box-shadow:0 4px 10px rgba(0,82,204,0.35);">
              ${emoji}
            </div>
            <div style="margin-top:4px;background:#fff;color:#0f172a;font-size:11px;font-weight:700;padding:2px 8px;border-radius:8px;border:1px solid #e2e8f0;box-shadow:0 2px 6px rgba(15,23,42,0.12);white-space:nowrap;">
              ${shortName} (${h.availableVehicles} xe)
            </div>
          </div>
        `,
        iconSize: [36, 36],
        iconAnchor: [18, 18],
      });

      const marker = L.marker(coords, { icon, interactive: Boolean(onSelectHub) });
      if (onSelectHub) marker.on('click', () => onSelectHub(h.hubId));
      marker.addTo(group);
    });

    // 2. Vẽ chấm đỏ Vị trí hiện tại của bạn
    if (userLocation && userLocation.latitude && userLocation.longitude) {
      const userCoords: [number, number] = [userLocation.latitude, userLocation.longitude];
      const userIcon = L.divIcon({
        className: 'vnu-user-location',
        html: `
          <div style="display:flex;flex-direction:column;align-items:center;width:24px;">
            <div style="width:18px;height:18px;border-radius:9999px;background:#EF4444;border:3px solid #fff;box-shadow:0 0 0 5px rgba(239,68,68,0.28);"></div>
            <div style="margin-top:4px;background:#EF4444;color:#fff;font-size:10px;font-weight:700;padding:2px 7px;border-radius:9999px;box-shadow:0 2px 6px rgba(239,68,68,0.35);white-space:nowrap;">
              📍 ${userLocation.label ?? 'Vị trí của bạn'}
            </div>
          </div>
        `,
        iconSize: [24, 24],
        iconAnchor: [12, 12],
      });

      L.marker(userCoords, { icon: userIcon, zIndexOffset: 1000 }).addTo(group);
    }
  }, [focusHubId, hubs, userLocation, onSelectHub]);

  const handleFocusUser = () => {
    if (onLocateMe) onLocateMe();
    if (userLocation && mapRef.current) {
      mapRef.current.flyTo([userLocation.latitude, userLocation.longitude], 16, { duration: 0.8 });
    }
  };

  return (
    <div className="relative w-full h-full rounded-xl overflow-hidden border border-slate-200/80">
      <div ref={containerRef} className="w-full h-full z-0" />

      <span className="absolute top-3 left-3 z-[400] bg-white/95 px-3 py-1 rounded-lg text-[11px] font-bold text-slate-700 shadow-xs border border-slate-200/70">
        Khuôn viên: ĐHQG-HCM Thủ Đức
      </span>

      {/* Nút phóng to / thu nhỏ / định vị GPS góc phải trên */}
      <div className="absolute top-3 right-3 z-[400] flex flex-col bg-white rounded-lg border border-slate-200 shadow-xs overflow-hidden text-xs font-bold text-slate-600">
        <button
          type="button"
          onClick={() => mapRef.current?.zoomIn()}
          title="Phóng to"
          className="w-7 h-7 hover:bg-slate-50 border-b border-slate-200"
        >
          +
        </button>
        <button
          type="button"
          onClick={() => mapRef.current?.zoomOut()}
          title="Thu nhỏ"
          className="w-7 h-7 hover:bg-slate-50 border-b border-slate-200"
        >
          −
        </button>
        <button
          type="button"
          onClick={handleFocusUser}
          title="Định vị vị trí hiện tại của bạn"
          className="w-7 h-7 hover:bg-red-50 text-red-600 flex items-center justify-center"
        >
          ⌖
        </button>
      </div>
    </div>
  );
};