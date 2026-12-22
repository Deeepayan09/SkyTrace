
import {
    MapContainer,
    TileLayer,
    Marker,
    Popup,
    Polyline,
    Tooltip,
    useMap,
    useMapEvents
} from 'react-leaflet';

import L from 'leaflet';
import { useEffect, useState } from 'react';

// Track current map zoom
function MapZoomTracker({ onZoomChange }) {
    const map = useMapEvents({
        zoomend: () => {
            onZoomChange(map.getZoom());
        }
    });

    useEffect(() => {
        onZoomChange(map.getZoom());
    }, [map, onZoomChange]);

    return null;
}

// Control map movement
function MapController({ selectedAircraft, flightRoute }) {
    const map = useMap();

    useEffect(() => {
        if (flightRoute?.departure && flightRoute?.arrival) {
            const bounds = L.latLngBounds([
                flightRoute.departure,
                flightRoute.arrival
            ]);

            map.fitBounds(bounds, {
                padding: [60, 60],
                maxZoom: 7,
                duration: 1.5
            });
        } else if (selectedAircraft) {
            map.flyTo(
                [
                    selectedAircraft.latitude,
                    selectedAircraft.longitude
                ],
                8,
                { duration: 1.5 }
            );
        }
    }, [selectedAircraft, flightRoute, map]);

    return null;
}

// Yellow aircraft icon
function createAircraftIcon(heading, isSelected) {
    const rotation = Number.isFinite(Number(heading))
        ? Number(heading)
        : 0;

    return L.divIcon({
        className: 'aircraft-marker',
        html: `
            <div class="skytrace-plane-wrapper">
                <span
                    class="skytrace-plane ${isSelected ? 'selected' : ''}"
                    style="transform: rotate(${rotation}deg)"
                >
                    ✈
                </span>
            </div>
        `,
        iconSize: [30, 30],
        iconAnchor: [15, 15]
    });
}

// Airport markers
function createAirportIcon(color) {
    return L.divIcon({
        className: 'airport-marker',
        html: `
            <div style="
                width: 14px;
                height: 14px;
                background: ${color};
                border: 2px solid white;
                border-radius: 50%;
                box-shadow: 0 0 10px ${color};
            "></div>
        `,
        iconSize: [20, 20],
        iconAnchor: [10, 10]
    });
}

function FlightMap({
    aircraft,
    selectedAircraft,
    onSelectAircraft,
    flightRoute
}) {
    const [currentZoom, setCurrentZoom] = useState(5);

    const departureIcon = createAirportIcon('#22c55e');
    const arrivalIcon = createAirportIcon('#ef4444');

    // Ignore aircraft with invalid coordinates
    const validAircraft = aircraft.filter(plane =>
        Number.isFinite(Number(plane.latitude)) &&
        Number.isFinite(Number(plane.longitude)) &&
        Number(plane.latitude) >= -90 &&
        Number(plane.latitude) <= 90 &&
        Number(plane.longitude) >= -180 &&
        Number(plane.longitude) <= 180
    );

    return (
        <MapContainer
            center={[20.5937, 78.9629]}
            zoom={5}
            minZoom={3}
            maxZoom={12}
            scrollWheelZoom={true}
            zoomControl={true}
            className="skytrace-map"
            style={{
                height: '100%',
                width: '100%'
            }}
        >
            <MapController
                selectedAircraft={selectedAircraft}
                flightRoute={flightRoute}
            />

            <MapZoomTracker onZoomChange={setCurrentZoom} />

            {/* Dark radar-style map tiles */}
            <TileLayer
                attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
                url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                maxZoom={19}
            />

            {/* Flight route */}
            {flightRoute?.departure && flightRoute?.arrival && (
                <>
                    <Polyline
                        positions={[
                            flightRoute.departure,
                            flightRoute.arrival
                        ]}
                        pathOptions={{
                            color: '#38bdf8',
                            weight: 3,
                            opacity: 0.9,
                            dashArray: '8, 10'
                        }}
                    />

                    <Marker
                        position={flightRoute.departure}
                        icon={departureIcon}
                    >
                        <Popup>
                            <strong>Departure</strong>
                            <br />
                            {flightRoute.departureName}
                        </Popup>
                    </Marker>

                    <Marker
                        position={flightRoute.arrival}
                        icon={arrivalIcon}
                    >
                        <Popup>
                            <strong>Arrival</strong>
                            <br />
                            {flightRoute.arrivalName}
                        </Popup>
                    </Marker>
                </>
            )}

            {/* Live aircraft */}
            {validAircraft.map(plane => {
                const isSelected =
                    selectedAircraft?.icao24 === plane.icao24;

                return (
                    <Marker
                        key={plane.icao24}
                        position={[
                            Number(plane.latitude),
                            Number(plane.longitude)
                        ]}
                        icon={createAircraftIcon(
                            plane.heading,
                            isSelected
                        )}
                        riseOnHover={true}
                        eventHandlers={{
                            click: () => onSelectAircraft(plane)
                        }}
                    >
                        {/* Callsign labels appear when zoomed in */}
                        {(currentZoom >= 6 || isSelected) && (
                            <Tooltip
                                permanent
                                direction="right"
                                offset={[10, 0]}
                                opacity={1}
                                className="skytrace-flight-label"
                            >
                                {plane.callsign?.trim() || 'UNKNOWN'}
                            </Tooltip>
                        )}

                        <Popup>
                            <strong>
                                {plane.callsign?.trim() || 'Unknown Flight'}
                            </strong>
                            <br />
                            Country: {plane.country || 'Unknown'}
                            <br />
                            Altitude: {plane.altitude?.toFixed(0) ?? 'N/A'} m
                            <br />
                            Speed: {plane.velocity?.toFixed(1) ?? 'N/A'} m/s
                            <br />
                            Heading: {plane.heading?.toFixed(1) ?? 'N/A'}°
                        </Popup>
                    </Marker>
                );
            })}
        </MapContainer>
    );
}

export default FlightMap;
