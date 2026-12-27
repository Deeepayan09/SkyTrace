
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

// Default radar view
const DEFAULT_CENTER = [20.5937, 78.9629];
const DEFAULT_ZOOM = 5;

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
function MapController({
    selectedAircraft,
    flightRoute,
    historicalTrack
}) {
    const map = useMap();

    useEffect(() => {
        if (!selectedAircraft) {
            map.flyTo(
                DEFAULT_CENTER,
                DEFAULT_ZOOM,
                { duration: 1.5 }
            );
            return;
        }

        // Prefer actual recorded waypoints when available
        if (historicalTrack?.length > 1) {
            const bounds = L.latLngBounds(historicalTrack);

            map.flyToBounds(bounds, {
                padding: [60, 60],
                maxZoom: 8,
                duration: 1.5
            });

            return;
        }

        // Fall back to airport route
        if (flightRoute?.departure && flightRoute?.arrival) {
            const bounds = L.latLngBounds([
                flightRoute.departure,
                flightRoute.arrival
            ]);

            map.flyToBounds(bounds, {
                padding: [60, 60],
                maxZoom: 7,
                duration: 1.5
            });

            return;
        }

        // Finally zoom to selected aircraft
        const latitude = Number(selectedAircraft.latitude);
        const longitude = Number(selectedAircraft.longitude);

        if (
            Number.isFinite(latitude) &&
            Number.isFinite(longitude)
        ) {
            map.flyTo(
                [latitude, longitude],
                8,
                { duration: 1.5 }
            );
        }

    }, [
        selectedAircraft,
        flightRoute,
        historicalTrack,
        map
    ]);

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
    flightRoute,
    historicalTrack = []
}) {
    const [currentZoom, setCurrentZoom] = useState(5);

    // Store recent live aircraft positions
    const [aircraftTrails, setAircraftTrails] = useState({});

    const departureIcon = createAirportIcon('#22c55e');
    const arrivalIcon = createAirportIcon('#ef4444');

    // Validate historical waypoints
    const validHistoricalTrack = historicalTrack
        .filter(point => {
            const latitude = Number(point.latitude);
            const longitude = Number(point.longitude);

            return (
                Number.isFinite(latitude) &&
                Number.isFinite(longitude) &&
                latitude >= -90 &&
                latitude <= 90 &&
                longitude >= -180 &&
                longitude <= 180
            );
        })
        .sort((a, b) => Number(a.time) - Number(b.time))
        .map(point => [
            Number(point.latitude),
            Number(point.longitude)
        ]);

    // Ignore aircraft with invalid coordinates
    const validAircraft = aircraft.filter(plane => {
        const latitude = Number(plane.latitude);
        const longitude = Number(plane.longitude);

        return (
            Number.isFinite(latitude) &&
            Number.isFinite(longitude) &&
            latitude >= -90 &&
            latitude <= 90 &&
            longitude >= -180 &&
            longitude <= 180
        );
    });

    // Record live aircraft positions whenever socket data updates
    useEffect(() => {
        setAircraftTrails(previousTrails => {
            const updatedTrails = { ...previousTrails };

            validAircraft.forEach(plane => {
                const latitude = Number(plane.latitude);
                const longitude = Number(plane.longitude);

                const previousPositions =
                    updatedTrails[plane.icao24] || [];

                const lastPosition =
                    previousPositions[previousPositions.length - 1];

                // Avoid duplicate positions
                if (
                    lastPosition &&
                    lastPosition[0] === latitude &&
                    lastPosition[1] === longitude
                ) {
                    return;
                }

                // Keep latest 100 live positions
                updatedTrails[plane.icao24] = [
                    ...previousPositions,
                    [latitude, longitude]
                ].slice(-100);
            });

            return updatedTrails;
        });
    }, [aircraft]);

    // Only display the selected aircraft's live trail
    const selectedLiveTrail = selectedAircraft
        ? aircraftTrails[selectedAircraft.icao24] || []
        : [];

    return (
        <MapContainer
            center={DEFAULT_CENTER}
            zoom={DEFAULT_ZOOM}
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
                historicalTrack={validHistoricalTrack}
            />

            <MapZoomTracker onZoomChange={setCurrentZoom} />

            {/* Dark radar-style map tiles */}
            <TileLayer
                attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
                url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                maxZoom={19}
            />

            {/* Airport-to-airport reference route */}
            {flightRoute?.departure && flightRoute?.arrival && (
                <>
                    <Polyline
                        positions={[
                            flightRoute.departure,
                            flightRoute.arrival
                        ]}
                        pathOptions={{
                            color: '#38bdf8',
                            weight: 2,
                            opacity: 0.5,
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

            {/* Actual historical track from OpenSky */}
            {selectedAircraft &&
                validHistoricalTrack.length > 1 && (
                    <Polyline
                        positions={validHistoricalTrack}
                        pathOptions={{
                            color: '#38bdf8',
                            weight: 4,
                            opacity: 0.95,
                            lineCap: 'round',
                            lineJoin: 'round'
                        }}
                    />
                )}

            {/* Live aircraft trail collected by SkyTrace */}
            {selectedAircraft &&
                selectedLiveTrail.length > 1 && (
                    <Polyline
                        positions={selectedLiveTrail}
                        pathOptions={{
                            color: '#facc15',
                            weight: 4,
                            opacity: 0.95,
                            lineCap: 'round',
                            lineJoin: 'round'
                        }}
                    />
                )}

            {/* Live aircraft markers */}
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
                        {/* Callsign labels */}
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

                        {/* Aircraft information popup */}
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
