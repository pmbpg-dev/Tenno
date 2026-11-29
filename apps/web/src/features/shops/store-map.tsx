'use client';
import { useEffect, useRef } from 'react';
import maplibregl from 'maplibre-gl';

/**
 * Map adapter #1: MapLibre GL with OpenStreetMap tiles (no API key, works without a paid provider).
 * Only a store's public location is ever shown; nothing about the visitor's location is read or sent.
 * To switch provider (Neshan, Mapbox...) replace the style/tiles here; callers do not change.
 */
export default function StoreMap({ lat, lng, label }: { lat: number; lng: number; label: string }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!ref.current) return;
    const map = new maplibregl.Map({
      container: ref.current,
      center: [lng, lat],
      zoom: 15,
      attributionControl: { compact: true },
      cooperativeGestures: true, // two-finger pan on touch devices, so the page can still scroll past the map
      style: {
        version: 8,
        sources: {
          osm: { type: 'raster', tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'], tileSize: 256, maxzoom: 19, attribution: '© OpenStreetMap' },
        },
        layers: [{ id: 'osm', type: 'raster', source: 'osm' }],
      },
    });
    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-left');
    new maplibregl.Marker({ color: '#000000' }).setLngLat([lng, lat]).addTo(map);
    return () => map.remove();
  }, [lat, lng]);

  return (
    <div
      ref={ref}
      role="region"
      aria-label={label}
      className="h-64 w-full overflow-hidden rounded-card border dark:[&_.maplibregl-canvas]:[filter:invert(1)_hue-rotate(180deg)_brightness(0.9)]"
    />
  );
}
