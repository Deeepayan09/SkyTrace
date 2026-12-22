
import FlightMap from './components/FlightMap';
import './styles/App.css';
import { useEffect, useState } from 'react';
import socket from './socket';
import airports from './data/airports';

// Resolve airport information using the global airport database
function getAirportDetails(airportInfo) {
    const unavailable = {
        name: 'Not available',
        city: 'Unknown',
        code: 'N/A',
        country: 'Unknown',
        latitude: null,
        longitude: null
    };

    if (!airportInfo) {
        return unavailable;
    }

    const icaoCode = airportInfo.icao?.trim().toUpperCase();
    const iataCode = airportInfo.iata?.trim().toUpperCase();

    // Search using ICAO first, then IATA
    const airport =
        (icaoCode && airports[icaoCode]) ||
        (iataCode && airports[iataCode]);

    if (!airport) {
        return {
            name:
                airportInfo.airport &&
                airportInfo.airport !== 'Unknown' &&
                airportInfo.airport !== 'Not available'
                    ? airportInfo.airport
                    : 'Airport information unavailable',

            city: 'Unknown',
            code: iataCode || icaoCode || 'N/A',
            country: 'Unknown',
            latitude: null,
            longitude: null
        };
    }

    return {
        name: airport.name || airportInfo.airport || 'Unknown',
        city: airport.city || 'Unknown',
        code: airport.iata || airport.iata_code || iataCode || airport.icao || icaoCode || 'N/A',
        country: airport.country || 'Unknown',
        latitude: Number.isFinite(Number(airport.latitude))
            ? Number(airport.latitude)
            : null,
        longitude: Number.isFinite(Number(airport.longitude))
            ? Number(airport.longitude)
            : null
    };
}

function App() {
    const [serverStatus, setServerStatus] = useState('Connecting...');
    const [aircraft, setAircraft] = useState([]);
    const [searchTerm, setSearchTerm] = useState('');
    const [selectedAircraft, setSelectedAircraft] = useState(null);

    // Aircraft filter
    const [aircraftFilter, setAircraftFilter] = useState('all');

    // Unified flight route data
    const [flightData, setFlightData] = useState(null);
    const [historyLoading, setHistoryLoading] = useState(false);
    const [historyError, setHistoryError] = useState('');

    // Backend health check
    useEffect(() => {
        fetch('http://localhost:5000/')
            .then(response => response.json())
            .then(data => setServerStatus(data.status))
            .catch(() => setServerStatus('Backend disconnected'));
    }, []);

    // Socket.IO connection
    useEffect(() => {
        socket.on('connect', () => {
            console.log('Connected to SkyTrace:', socket.id);
        });

        socket.on('serverMessage', data => {
            console.log(data.message);
        });

        socket.on('aircraftData', data => {
            setAircraft(data);
        });

        socket.on('disconnect', () => {
            console.log('Disconnected from SkyTrace');
        });

        return () => {
            socket.off('connect');
            socket.off('serverMessage');
            socket.off('aircraftData');
            socket.off('disconnect');
        };
    }, []);

    // Fetch unified route information whenever an aircraft is selected
    useEffect(() => {
        if (!selectedAircraft) {
            setFlightData(null);
            setHistoryError('');
            setHistoryLoading(false);
            return;
        }

        const controller = new AbortController();

        async function fetchFlightRoute() {
            setHistoryLoading(true);
            setHistoryError('');
            setFlightData(null);

            try {
                const icao24 = selectedAircraft.icao24;
                const callsign = selectedAircraft.callsign?.trim() || '';

                const url =
                    `http://localhost:5000/api/flight-route/${icao24}` +
                    `?callsign=${encodeURIComponent(callsign)}`;

                const response = await fetch(url, {
                    signal: controller.signal
                });

                const data = await response.json();

                if (!response.ok || !data.success) {
                    throw new Error(
                        data.message || 'Unable to fetch flight route'
                    );
                }

                console.log('SkyTrace flight data:', data);

                setFlightData(data);

            } catch (error) {
                if (error.name !== 'AbortError') {
                    console.error('Flight route error:', error);
                    setHistoryError(error.message);
                }
            } finally {
                if (!controller.signal.aborted) {
                    setHistoryLoading(false);
                }
            }
        }

        fetchFlightRoute();

        return () => controller.abort();

    }, [selectedAircraft?.icao24, selectedAircraft?.callsign]);

    // Aircraft statistics
    const airborne = aircraft.filter(
        plane => plane.onGround === false
    ).length;

    const onGround = aircraft.filter(
        plane => plane.onGround === true
    ).length;

    // Apply aircraft status filter and callsign search together
    const filteredAircraft = aircraft.filter(plane => {
        const matchesSearch = plane.callsign
            ?.toLowerCase()
            .includes(searchTerm.toLowerCase());

        const matchesFilter =
            aircraftFilter === 'all' ||
            (aircraftFilter === 'airborne' && plane.onGround === false) ||
            (aircraftFilter === 'ground' && plane.onGround === true);

        return matchesSearch && matchesFilter;
    });

    // Search aircraft
    const handleSearch = event => {
        setSearchTerm(event.target.value);
        setSelectedAircraft(null);
    };

    // Select aircraft
    const handleSelectAircraft = plane => {
        setSelectedAircraft(plane);
        setSearchTerm(plane.callsign);
    };

    // Change aircraft filter
    const handleFilterChange = filter => {
        setAircraftFilter(filter);
    };

    // Unified API response
    const route = flightData?.route;

    // Aircraft is outside route in the backend response
    const aircraftInfo = flightData?.aircraft;

    const latestFlight = flightData?.history?.latestFlight;

    // Resolve airport details from the global database
    const departureAirport = getAirportDetails(route?.departure);
    const arrivalAirport = getAirportDetails(route?.arrival);

    // Aircraft type and registration
    const aircraftType =
        aircraftInfo?.iata ||
        aircraftInfo?.icao ||
        'Not available';

    const aircraftRegistration =
        aircraftInfo?.registration ||
        'Not available';

    // Flight date and time in IST
    const flightDate = latestFlight?.firstSeen
        ? new Date(latestFlight.firstSeen * 1000)
        : null;

    const flightTime = flightDate
        ? flightDate.toLocaleString('en-IN', {
            dateStyle: 'medium',
            timeStyle: 'short',
            timeZone: 'Asia/Kolkata'
        })
        : 'N/A';

    // Prepare route coordinates for Leaflet
    const flightRoute =
        departureAirport.latitude != null &&
        departureAirport.longitude != null &&
        arrivalAirport.latitude != null &&
        arrivalAirport.longitude != null
            ? {
                departure: [
                    departureAirport.latitude,
                    departureAirport.longitude
                ],
                arrival: [
                    arrivalAirport.latitude,
                    arrivalAirport.longitude
                ],
                departureName: departureAirport.name,
                arrivalName: arrivalAirport.name
            }
            : null;

    // Filter button styling
    const getFilterStyle = filter => ({
        padding: '9px 16px',
        borderRadius: '6px',
        border: aircraftFilter === filter
            ? '1px solid #00bfff'
            : '1px solid #334155',
        background: aircraftFilter === filter
            ? 'rgba(0, 191, 255, 0.15)'
            : '#111c30',
        color: aircraftFilter === filter ? '#00bfff' : '#cbd5e1',
        cursor: 'pointer',
        fontWeight: aircraftFilter === filter ? '600' : '400',
        transition: 'all 0.2s ease'
    });

    return (
        <div className="app">

            {/* Header */}
            <header className="dashboard-header">
                <div className="logo">✈ SKYTRACE</div>

                <div className="live-status">
                    <span className="live-dot"></span>
                    LIVE TRACKING
                </div>
            </header>

            <main className="dashboard-content">

                {/* Statistics */}
                <section className="stats-container">

                    <div className="stat-card">
                        <div className="stat-label">Total Aircraft</div>
                        <div className="stat-value">{aircraft.length}</div>
                    </div>

                    <div className="stat-card">
                        <div className="stat-label">Airborne</div>
                        <div className="stat-value">{airborne}</div>
                    </div>

                    <div className="stat-card">
                        <div className="stat-label">On Ground</div>
                        <div className="stat-value">{onGround}</div>
                    </div>

                </section>

                {/* Search */}
                <div className="search-container">
                    <input
                        type="text"
                        placeholder="Search flight by callsign..."
                        value={searchTerm}
                        onChange={handleSearch}
                    />

                    {searchTerm && (
                        <div className="search-results">
                            {filteredAircraft.length > 0 ? (
                                filteredAircraft.slice(0, 8).map(plane => (
                                    <div
                                        key={plane.icao24}
                                        className="search-result"
                                        onClick={() => handleSelectAircraft(plane)}
                                    >
                                        <strong>{plane.callsign}</strong>
                                        <span>{plane.country}</span>
                                    </div>
                                ))
                            ) : (
                                <div className="search-result">
                                    No matching aircraft found
                                </div>
                            )}
                        </div>
                    )}
                </div>

                {/* Aircraft Filters */}
                <section
                    className="aircraft-filters"
                    style={{
                        display: 'flex',
                        alignItems: 'center',
                        flexWrap: 'wrap',
                        gap: '10px',
                        marginBottom: '18px'
                    }}
                >
                    <span
                        style={{
                            color: '#94a3b8',
                            fontSize: '13px',
                            fontWeight: '600',
                            marginRight: '5px'
                        }}
                    >
                        FILTER AIRCRAFT:
                    </span>

                    <button
                        style={getFilterStyle('all')}
                        onClick={() => handleFilterChange('all')}
                    >
                        All ({aircraft.length})
                    </button>

                    <button
                        style={getFilterStyle('airborne')}
                        onClick={() => handleFilterChange('airborne')}
                    >
                        Airborne ({airborne})
                    </button>

                    <button
                        style={getFilterStyle('ground')}
                        onClick={() => handleFilterChange('ground')}
                    >
                        On Ground ({onGround})
                    </button>

                    <span
                        style={{
                            color: '#64748b',
                            fontSize: '12px',
                            marginLeft: 'auto'
                        }}
                    >
                        Showing {filteredAircraft.length} aircraft
                    </span>
                </section>

                {/* Map and Sidebar */}
                <div className="dashboard-main">

                    <div className="map-container">
                        <FlightMap
                            aircraft={filteredAircraft}
                            selectedAircraft={selectedAircraft}
                            onSelectAircraft={handleSelectAircraft}
                            flightRoute={flightRoute}
                        />
                    </div>

                    {/* Flight Details Sidebar */}
                    <aside className="flight-sidebar">

                        <div className="sidebar-header">
                            <div className="sidebar-title">
                                FLIGHT DETAILS
                            </div>

                            <button
                                className="sidebar-close"
                                onClick={() => setSelectedAircraft(null)}
                            >
                                ×
                            </button>
                        </div>

                        {selectedAircraft ? (
                            <>

                                <div className="flight-callsign">
                                    {selectedAircraft.callsign}
                                </div>

                                <div className="flight-country">
                                    {selectedAircraft.country}
                                </div>

                                <div className="flight-status">
                                    {selectedAircraft.onGround
                                        ? 'ON GROUND'
                                        : 'AIRBORNE'}
                                </div>

                                {/* Aircraft Metrics */}
                                <div className="flight-details-grid">

                                    <div>
                                        <div className="detail-label">
                                            ALTITUDE
                                        </div>
                                        <div className="detail-value">
                                            {selectedAircraft.altitude?.toFixed(0) ?? 'N/A'} m
                                        </div>
                                    </div>

                                    <div>
                                        <div className="detail-label">
                                            VELOCITY
                                        </div>
                                        <div className="detail-value">
                                            {selectedAircraft.velocity?.toFixed(1) ?? 'N/A'} m/s
                                        </div>
                                    </div>

                                    <div>
                                        <div className="detail-label">
                                            HEADING
                                        </div>
                                        <div className="detail-value">
                                            {selectedAircraft.heading?.toFixed(1) ?? 'N/A'}°
                                        </div>
                                    </div>

                                    <div>
                                        <div className="detail-label">
                                            VERTICAL RATE
                                        </div>
                                        <div className="detail-value">
                                            {selectedAircraft.verticalRate?.toFixed(1) ?? 'N/A'} m/s
                                        </div>
                                    </div>

                                </div>

                                {/* Flight Route Information */}
                                <div className="route-section">

                                    <div className="sidebar-title">
                                        FLIGHT ROUTE
                                    </div>

                                    {historyLoading ? (
                                        <p className="sidebar-empty">
                                            Loading flight route...
                                        </p>
                                    ) : historyError ? (
                                        <p className="sidebar-empty">
                                            {historyError}
                                        </p>
                                    ) : (
                                        <div className="route-details">

                                            {/* Airline and Flight Number */}
                                            <div className="route-point">
                                                <span className="route-label">
                                                    AIRLINE
                                                </span>

                                                <strong>
                                                    {route?.airline || 'Unknown'}
                                                </strong>

                                                <span className="route-label">
                                                    FLIGHT NUMBER: {route?.flightNumber || 'Unknown'}
                                                </span>
                                            </div>

                                            {/* Aircraft Information */}
                                            <div className="route-point">
                                                <span className="route-label">
                                                    AIRCRAFT TYPE
                                                </span>

                                                <strong>
                                                    {aircraftType}
                                                </strong>

                                                <span className="route-label">
                                                    REGISTRATION
                                                </span>

                                                <strong>
                                                    {aircraftRegistration}
                                                </strong>
                                            </div>

                                            {/* Departure Airport */}
                                            <div className="route-point">
                                                <span className="route-label">
                                                    DEPARTURE
                                                </span>

                                                <strong>
                                                    {departureAirport.name}
                                                </strong>

                                                <span className="route-label">
                                                    {departureAirport.city} | {departureAirport.country}
                                                </span>

                                                <span className="route-label">
                                                    {departureAirport.code}
                                                </span>
                                            </div>

                                            <div className="route-line">
                                                <span>✈</span>
                                            </div>

                                            {/* Arrival Airport */}
                                            <div className="route-point">
                                                <span className="route-label">
                                                    ARRIVAL
                                                </span>

                                                <strong>
                                                    {arrivalAirport.name}
                                                </strong>

                                                <span className="route-label">
                                                    {arrivalAirport.city} | {arrivalAirport.country}
                                                </span>

                                                <span className="route-label">
                                                    {arrivalAirport.code}
                                                </span>
                                            </div>

                                            {/* Flight Status */}
                                            <div className="route-point">
                                                <span className="route-label">
                                                    FLIGHT STATUS
                                                </span>

                                                <strong>
                                                    {route?.status || 'Unknown'}
                                                </strong>
                                            </div>

                                            {/* Flight Date and Time */}
                                            <div className="route-point">
                                                <span className="route-label">
                                                    FLIGHT DATE & TIME
                                                </span>

                                                <strong>
                                                    {flightTime}
                                                </strong>

                                                <span className="route-label">
                                                    Indian Standard Time (IST)
                                                </span>
                                            </div>

                                            {/* Data Source */}
                                            <div className="route-point">
                                                <span className="route-label">
                                                    DATA SOURCE
                                                </span>

                                                <strong>
                                                    {route?.source || 'Unknown'}
                                                </strong>
                                            </div>

                                        </div>
                                    )}

                                </div>

                            </>
                        ) : (
                            <p className="sidebar-empty">
                                Select an aircraft from the map or search bar
                                to view its flight details.
                            </p>
                        )}

                    </aside>

                </div>

            </main>
        </div>
    );
}

export default App;
