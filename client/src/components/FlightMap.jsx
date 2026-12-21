
import {
    MapContainer,
    TileLayer,
    Marker,
    Popup,
    Polyline,
    useMap
} from 'react-leaflet';

import L from 'leaflet';
import { useEffect } from 'react';

// Controls map movement
function MapController({ selectedAircraft, flightRoute }) {
    const map = useMap();

    useEffect(() => {
        if (flightRoute) {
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
                [selectedAircraft.latitude, selectedAircraft.longitude],
                8,
                { duration: 1.5 }
            );
        }
    }, [selectedAircraft, flightRoute, map]);

    return null;
}

// Aircraft icon
function createAircraftIcon(heading, isSelected) {
    return L.divIcon({
        className: 'aircraft-marker',
        html: `
            <div style="
                transform: rotate(${heading || 0}deg);
                color: ${isSelected ? '#facc15' : '#38bdf8'};
                font-size: ${isSelected ? '34px' : '25px'};
                text-shadow: ${isSelected
                    ? '0 0 8px #facc15, 0 0 16px #facc15'
                    : '0 0 6px #0284c7'};
                text-align: center;
            ">
                ✈
            </div>
        `,
        iconSize: [40, 40],
        iconAnchor: [20, 20]
    });
}

// Airport icon
function createAirportIcon(color) {
    return L.divIcon({
        className: 'airport-marker',
        html: `
            <div style="
                background: ${color};
                width: 14px;
                height: 14px;
                border: 3px solid white;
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
    const departureIcon = createAirportIcon('#22c55e');
    const arrivalIcon = createAirportIcon('#ef4444');

    return (
        <MapContainer
            center={[20.5937, 78.9629]}
            zoom={5}
            style={{
                height: '600px',
                width: '100%',
                minHeight: '600px'
            }}
        >
            <MapController
                selectedAircraft={selectedAircraft}
                flightRoute={flightRoute}
            />

            <TileLayer
                attribution='&copy; OpenStreetMap contributors'
                url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            />

            {/* Flight route line */}
            {flightRoute && (
                <>
                    <Polyline
                        positions={[
                            flightRoute.departure,
                            flightRoute.arrival
                        ]}
                        pathOptions={{
                            color: '#38bdf8',
                            weight: 4,
                            opacity: 0.85,
                            dashArray: '10, 10'
                        }}
                    />

                    {/* Departure airport */}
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

                    {/* Arrival airport */}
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

            {/* Aircraft markers */}
            {aircraft.map(plane => (
                <Marker
                    key={plane.icao24}
                    position={[plane.latitude, plane.longitude]}
                    icon={createAircraftIcon(
                        plane.heading,
                        selectedAircraft?.icao24 === plane.icao24
                    )}
                    eventHandlers={{
                        click: () => onSelectAircraft(plane)
                    }}
                >
                    <Popup>
                        <strong>{plane.callsign}</strong>
                        <br />
                        Country: {plane.country}
                        <br />
                        Altitude: {plane.altitude?.toFixed(0)} m
                        <br />
                        Speed: {plane.velocity?.toFixed(1)} m/s
                        <br />
                        Heading: {plane.heading?.toFixed(1)}°
                    </Popup>
                </Marker>
            ))}
        </MapContainer>
    );
}

export default FlightMap;
