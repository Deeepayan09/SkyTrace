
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

// Aircraft icon
function createAircraftIcon(heading, isSelected) {
    return L.divIcon({
        className: 'aircraft-marker',
        html: `
            <div style="
                width: 40px;
                height: 40px;
                display: flex;
                align-items: center;
                justify-content: center;
                transform: rotate(${heading || 0}deg);
                color: ${isSelected ? '#facc15' : '#38bdf8'};
                font-size: ${isSelected ? '34px' : '25px'};
                text-shadow: ${isSelected
                    ? '0 0 8px #facc15, 0 0 16px #facc15'
                    : '0 0 6px #0284c7'};
                cursor: pointer;
                transition: color 0.2s ease;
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
                cursor: pointer;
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
            scrollWheelZoom={true}
            style={{
                height: '100%',
                width: '100%',
                minHeight: '300px'
            }}
        >
            <MapController
                selectedAircraft={selectedAircraft}
                flightRoute={flightRoute}
            />

            <TileLayer
                attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
                url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            />

            {/* Flight route line */}
            {flightRoute?.departure && flightRoute?.arrival && (
                <>
                    <Polyline
                        positions={[
                            flightRoute.departure,
                            flightRoute.arrival
                        ]}
                        pathOptions={{
                            color: '#38bdf8',
                            weight: 4,
                            opacity: 0.9,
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
                    position={[
                        plane.latitude,
                        plane.longitude
                    ]}
                    icon={createAircraftIcon(
                        plane.heading,
                        selectedAircraft?.icao24 === plane.icao24
                    )}
                    eventHandlers={{
                        click: () => onSelectAircraft(plane)
                    }}
                >
                    <Popup>
                        <strong>
                            {plane.callsign || 'Unknown Flight'}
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
            ))}
        </MapContainer>
    );
}

export default FlightMap;
