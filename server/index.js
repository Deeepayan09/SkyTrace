
const express = require('express');
const cors = require('cors');
const http = require('http');
const { Server } = require('socket.io');

require('dotenv').config();

const {
    getAccessToken,
    getAircraftStates,
    getAircraftFlights
} = require('./services/openSkyService');

const {
    getFlightRoute
} = require('./services/aviationstackService');

const app = express();
const server = http.createServer(app);

const io = new Server(server, {
    cors: {
        origin: 'http://localhost:5173',
        methods: ['GET', 'POST']
    }
});

app.use(cors());
app.use(express.json());

// Health check
app.get('/', (req, res) => {
    res.json({
        message: 'Welcome to SkyTrace API',
        status: 'Server is running'
    });
});

// OpenSky authentication test
app.get('/api/opensky/auth-test', async (req, res) => {
    try {
        await getAccessToken();

        res.json({
            success: true,
            message: 'OpenSky authentication successful'
        });

    } catch (error) {
        res.status(500).json({
            success: false,
            message: 'OpenSky authentication failed'
        });
    }
});

// Aircraft data test endpoint
app.get('/api/opensky/states', async (req, res) => {
    try {
        const aircraft = await getAircraftStates();

        res.json({
            success: true,
            totalAircraft: aircraft.length,
            sample: aircraft.slice(0, 5)
        });

    } catch (error) {
        console.error(
            'Aircraft fetch failed:',
            error.response?.data || error.message
        );

        res.status(500).json({
            success: false,
            message: 'Failed to fetch aircraft data'
        });
    }
});

// Aircraft flight history endpoint (OpenSky)
app.get('/api/opensky/flights/:icao24', async (req, res) => {
    try {
        const { icao24 } = req.params;

        if (!/^[a-fA-F0-9]{6}$/.test(icao24)) {
            return res.status(400).json({
                success: false,
                message: 'Invalid ICAO24 aircraft identifier'
            });
        }

        const flights = await getAircraftFlights(icao24);

        res.json({
            success: true,
            icao24,
            totalFlights: flights.length,
            flights
        });

    } catch (error) {
        console.error(
            'Flight history fetch failed:',
            error.response?.data || error.message
        );

        res.status(500).json({
            success: false,
            message: 'Failed to fetch aircraft flight history'
        });
    }
});

// Existing Aviationstack route endpoint
app.get('/api/flights/:callsign', async (req, res) => {
    try {
        const callsign = req.params.callsign;

        if (!callsign || !callsign.trim()) {
            return res.status(400).json({
                success: false,
                message: 'Flight callsign is required'
            });
        }

        const route = await getFlightRoute(callsign);

        if (!route) {
            return res.status(404).json({
                success: false,
                message: 'Flight route not found'
            });
        }

        res.json({
            success: true,
            route
        });

    } catch (error) {
        console.error(
            'Flight route lookup failed:',
            error.response?.data || error.message
        );

        res.status(500).json({
            success: false,
            message: 'Failed to fetch flight route'
        });
    }
});

// Helper: Check whether airport information is available
function hasAirportInformation(airport) {
    if (!airport) return false;

    return Boolean(
        airport.icao ||
        airport.iata ||
        (airport.airport && airport.airport !== 'Unknown')
    );
}

// Unified route lookup: Aviationstack + OpenSky
app.get('/api/flight-route/:icao24', async (req, res) => {
    try {
        const { icao24 } = req.params;
        const callsign = req.query.callsign;

        if (!/^[a-fA-F0-9]{6}$/.test(icao24)) {
            return res.status(400).json({
                success: false,
                message: 'Invalid ICAO24 aircraft identifier'
            });
        }

        // Fetch both data sources independently
        const [historyResult, aviationResult] = await Promise.allSettled([
            getAircraftFlights(icao24),
            callsign ? getFlightRoute(callsign) : Promise.resolve(null)
        ]);

        const history =
            historyResult.status === 'fulfilled'
                ? historyResult.value
                : [];

        const aviationRoute =
            aviationResult.status === 'fulfilled'
                ? aviationResult.value
                : null;

        if (historyResult.status === 'rejected') {
            console.error(
                'OpenSky route history error:',
                historyResult.reason.message
            );
        }

        if (aviationResult.status === 'rejected') {
            console.error(
                'Aviationstack route error:',
                aviationResult.reason.message
            );
        }

        // Find the latest historical record containing airport information
        const latestFlight = history
            .filter(flight =>
                flight.estDepartureAirport ||
                flight.estArrivalAirport
            )
            .sort((a, b) => b.lastSeen - a.lastSeen)[0];

        // Convert OpenSky airport codes into a common structure
        const openSkyDeparture = latestFlight?.estDepartureAirport
            ? {
                airport: latestFlight.estDepartureAirport,
                icao: latestFlight.estDepartureAirport,
                iata: null
            }
            : null;

        const openSkyArrival = latestFlight?.estArrivalAirport
            ? {
                airport: latestFlight.estArrivalAirport,
                icao: latestFlight.estArrivalAirport,
                iata: null
            }
            : null;

        // Prefer Aviationstack when it has airport information.
        // Otherwise, fall back to OpenSky historical information.
        const aviationDeparture = aviationRoute?.departure;
        const aviationArrival = aviationRoute?.arrival;

        const departure = hasAirportInformation(aviationDeparture)
            ? aviationDeparture
            : openSkyDeparture;

        const arrival = hasAirportInformation(aviationArrival)
            ? aviationArrival
            : openSkyArrival;

        let source = 'Unavailable';

        if (
            hasAirportInformation(aviationDeparture) ||
            hasAirportInformation(aviationArrival)
        ) {
            source = 'Aviationstack';
        }

        if (
            source === 'Unavailable' &&
            (openSkyDeparture || openSkyArrival)
        ) {
            source = 'OpenSky historical data';
        } else if (
            source === 'Aviationstack' &&
            (openSkyDeparture || openSkyArrival)
        ) {
            source = 'Aviationstack + OpenSky';
        }

        res.json({
            success: true,
            icao24,
            callsign: callsign || null,

            route: {
                departure: departure || {
                    airport: 'Not available',
                    icao: null,
                    iata: null
                },

                arrival: arrival || {
                    airport: 'Not available',
                    icao: null,
                    iata: null
                },

                airline: aviationRoute?.airline || 'Unknown',
                flightNumber: aviationRoute?.flightNumber || callsign || 'Unknown',
                status: aviationRoute?.status || 'Unknown',
                source
            },

            // NEW: Aircraft information from Aviationstack
            aircraft: aviationRoute?.aircraft || {
                registration: null,
                iata: null,
                icao: null
            },

            history: {
                totalFlights: history.length,
                latestFlight: latestFlight || null
            }
        });

    } catch (error) {
        console.error(
            'Unified route lookup failed:',
            error.response?.data || error.message
        );

        res.status(500).json({
            success: false,
            message: 'Failed to fetch unified flight route'
        });
    }
});

// Store latest aircraft data
let latestAircraft = [];
let isFetching = false;

// Fetch and broadcast aircraft positions
async function updateAircraftData() {
    if (isFetching) return;

    isFetching = true;

    try {
        const aircraft = await getAircraftStates();

        latestAircraft = aircraft;

        io.emit('aircraftData', latestAircraft);

        console.log(`Updated ${aircraft.length} aircraft positions`);

    } catch (error) {
        console.error('Aircraft update failed:', error.message);

    } finally {
        isFetching = false;
    }
}

// Socket.IO connection
io.on('connection', (socket) => {
    console.log('Frontend connected:', socket.id);

    socket.emit('serverMessage', {
        message: 'Welcome to SkyTrace Real-Time Tracking!'
    });

    socket.emit('aircraftData', latestAircraft);

    socket.on('disconnect', () => {
        console.log('Frontend disconnected:', socket.id);
    });
});

// Initial fetch and automatic updates every 30 seconds
updateAircraftData();

setInterval(updateAircraftData, 30000);

const PORT = process.env.PORT || 5000;

server.listen(PORT, () => {
    console.log(`SkyTrace server running on port ${PORT}`);
});
