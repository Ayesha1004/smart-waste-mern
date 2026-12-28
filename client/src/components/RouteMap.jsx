import { useEffect } from "react";
import { MapContainer, TileLayer, Marker, Polyline, Popup, CircleMarker, useMap } from "react-leaflet";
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
    if (!positions.length) return;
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
  const validPair = (p) => Array.isArray(p) && p.length === 2 &&
    Number.isFinite(p[0]) && Math.abs(p[0]) <= 90 &&
    Number.isFinite(p[1]) && Math.abs(p[1]) <= 180;
  const depot = route.depot ? [route.depot.latitude, route.depot.longitude] : null;
  const depotPosition = validPair(depot) ? depot : null;
  const tripList = Array.isArray(route.trips) ? route.trips : [];
  const colors = ["#2f6fb0", "#15803d", "#7c3aed", "#0e7490", "#be185d"];
  const lines = tripList.length
    ? tripList.map((trip, index) => {
        const geometry = Array.isArray(trip.geometry) ? trip.geometry : [];
        const hasGeometry = geometry.length >= 2 && geometry.every(validPair);
        // Missing geometry must never be rendered as a road route.
        const tripPositions = route.stops
          .filter(stop => trip.stopSequences?.includes(stop.sequence))
          .sort((a, b) => a.sequence - b.sequence)
          .map(stop => [stop.latitude, stop.longitude]);
        const fallback = depotPosition && tripPositions.length
          ? [depotPosition, ...tripPositions, depotPosition]
          : tripPositions;
        return {
          key: trip.tripNumber ?? index + 1,
          positions: hasGeometry ? geometry : fallback,
          road: trip.routingMode === "road" && hasGeometry,
          color: colors[index % colors.length],
          reason: trip.fallbackReason || (!hasGeometry ? "Road geometry unavailable" : ""),
        };
      })
    // Existing saved routes retain their original straight-line representation.
    : [{ key: "legacy", positions, road: false, color: "#64748b", reason: "Older saved route" }];
  const allPositions = [
    ...positions,
    ...lines.flatMap(line => line.positions),
    ...(depotPosition ? [depotPosition] : []),
  ].filter(validPair);
  const estimatedLines = lines.filter(line => !line.road);
  const roadCount = lines.length - estimatedLines.length;

  return (
    <div className="map-container" style={{ position: "relative" }}>
      <MapContainer center={positions[0]} zoom={13} style={{ height: "100%", width: "100%" }}>
        <TileLayer
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          attribution="&copy; OpenStreetMap contributors"
        />
        <FitToRoute positions={allPositions} />
        {lines.map(line => line.positions.length >= 2 && (
          <Polyline
            key={line.key}
            positions={line.positions}
            pathOptions={{
              color: line.road ? line.color : "#b45309",
              weight: 4,
              dashArray: line.road ? undefined : "8,8",
              opacity: 0.9,
            }}
          >
            <Popup>
              {line.key === "legacy" ? "Legacy route" : `Trip ${line.key}`}
              {" — "}{line.road ? "Road-based route" : "Straight-line estimate"}
              {line.reason && !line.road && <><br />{line.reason}</>}
            </Popup>
          </Polyline>
        ))}
        {depotPosition && (
          <CircleMarker center={depotPosition} radius={9} pathOptions={{ color: "#ffffff", weight: 3, fillColor: "#172554", fillOpacity: 1 }}>
            <Popup>Collection depot — start and return for each trip</Popup>
          </CircleMarker>
        )}
        {route.stops.map((s) => (
          <Marker key={s.sequence} position={[s.latitude, s.longitude]} icon={stopIcon(s.sequence)}>
            <Popup>
              Stop {s.sequence} — {s.city}
              {s.tripNumber && <><br />Trip {s.tripNumber}</>}
            </Popup>
          </Marker>
        ))}
      </MapContainer>
      <div style={{
        position: "absolute", top: 10, right: 10, zIndex: 500,
        background: "#fff", color: "#172554", padding: "8px 10px",
        borderRadius: 6, boxShadow: "0 1px 5px #0003", fontSize: 12,
        maxWidth: "65%", lineHeight: 1.4,
      }} aria-label="Route legend">
        {tripList.length > 0 && <strong>{tripList.length} collection trip{tripList.length !== 1 ? "s" : ""}</strong>}
        {roadCount > 0 && <div><span style={{ color: "#2f6fb0", fontWeight: 700 }}>━</span> Road-based (solid): {roadCount}</div>}
        {estimatedLines.length > 0 && <div><span style={{ color: "#b45309", fontWeight: 700 }}>┄</span> {tripList.length ? `Estimated (dashed): ${estimatedLines.length}` : "Legacy straight-line route"}.</div>}
        {depotPosition && <div>● Depot (start / return)</div>}
        {estimatedLines.length > 0 && <div>Dashed paths are not driving directions.</div>}
      </div>
    </div>
  );
}
