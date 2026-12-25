import { useEffect } from "react";
import { MapContainer, TileLayer, Marker, Polyline, Popup, useMap } from "react-leaflet";
import L from "leaflet";

function stopIcon(sequence) {
  return L.divIcon({
    className: "route-stop-marker",
    html: `<div class="route-stop-number">${sequence}</div>`,
    iconSize: [30, 30],
    iconAnchor: [15, 15],
    popupAnchor: [0, -15],
  });
}

// MapContainer only reads center/zoom on mount, so selecting a different
// route would otherwise leave the map looking at the previous one. Fit the
// view to every stop whenever the route changes.
function FitToRoute({ positions }) {
  const map = useMap();
  useEffect(() => {
    map.invalidateSize();
    if (positions.length === 1) {
      map.setView(positions[0], 15);
    } else {
      map.fitBounds(L.latLngBounds(positions), { padding: [32, 32], maxZoom: 16 });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, JSON.stringify(positions)]);

  useEffect(() => {
    const onResize = () => map.invalidateSize();
    window.addEventListener("resize", onResize);
    window.addEventListener("orientationchange", onResize);
    return () => {
      window.removeEventListener("resize", onResize);
      window.removeEventListener("orientationchange", onResize);
    };
  }, [map]);

  return null;
}

/**
 * route: { stops: [{ sequence, latitude, longitude, city, reportId }], ... } or null
 */
export default function RouteMap({ route }) {
  if (!route || !route.stops || route.stops.length === 0) {
    return (
      <div className="map-container route-map-empty">
        <svg viewBox="0 0 24 24" width="40" height="40" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <circle cx="6" cy="19" r="2" />
          <circle cx="18" cy="5" r="2" />
          <path d="M8 19h6a4 4 0 000-8h-4a4 4 0 010-8h6" />
        </svg>
        <p>Select or generate a route to see it on the map.</p>
      </div>
    );
  }

  const positions = route.stops.map((s) => [s.latitude, s.longitude]);

  return (
    <div className="map-container">
      <MapContainer center={positions[0]} zoom={13} style={{ height: "100%", width: "100%" }}>
        <TileLayer
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          attribution="&copy; OpenStreetMap contributors"
        />
        <FitToRoute positions={positions} />
        <Polyline positions={positions} pathOptions={{ color: "#2f6fb0", weight: 4, dashArray: "8,8" }} />
        {route.stops.map((s) => (
          <Marker key={s.sequence} position={[s.latitude, s.longitude]} icon={stopIcon(s.sequence)}>
            <Popup>
              Stop {s.sequence} — {s.city}
            </Popup>
          </Marker>
        ))}
      </MapContainer>
    </div>
  );
}
