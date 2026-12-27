
const express = require('express');
const cors = require('cors');
const http = require('http');
const https = require('https');
const { Server } = require('socket.io');

require('dotenv').config();

const {
    getAccessToken,
    getAircraftStates,
    getAircraftFlights,
    getAircraftTrack
} = require('./services/openSkyService');

const {
    getFlightRoute
} = require('./services/aviationstackService');

const app = express();
const server = http.createServer(app);

// ==========================================
// CORS CONFIGURATION
// ==========================================

const allowedOrigins = (
    process.env.FRONTEND_URL || 'http://localhost:5173'
)
    .split(',')
    .map(origin => origin.trim())
    .filter(Boolean);

const corsOptions = {
    origin: (origin, callback) => {
        if (!origin || allowedOrigins.includes(origin)) {
            return callback(null, true);
        }

        return callback(new Error('Not allowed by CORS'));
    },
    methods: ['GET', 'POST'],
    credentials: false
};

const io = new Server(server, {
    cors: corsOptions
});

app.use(cors(corsOptions));
app.use(express.json());

// ==========================================
// TEMPORARY OUTBOUND NETWORK DIAGNOSTIC
// ==========================================

function testHttpsConnection(url) {
    return new Promise((resolve) => {
        const request = https.get(url, (response) => {
            const statusCode = response.statusCode;

            response.resume();

            resolve({
                reachable: true,
                statusCode
            });
        });

        request.setTimeout(15000, () => {
            request.destroy(new Error('Connection timed out'));
        });

        request.on('error', (error) => {
            resolve({
                reachable: false,
                error: error.code || error.message
            });
        });
    });
}

app.get('/api/diagnostics/outbound', async (req, res) => {
    try {
        const [google, openSky] = await Promise.all([
            testHttpsConnection('https://www.google.com'),
            //testHttpsConnection('https://auth.opensky-network.org')
            testHttpsConnection('https://opensky-network.org')
        ]);

        res.json({
            diagnostic: 'Outbound HTTPS connectivity',
            google,
            openSky
        });

    } catch (error) {
        console.error('Outbound diagnostic failed:', error.message);

        res.status(500).json({
            success: false,
            message: 'Outbound diagnostic failed'
        });
    }
});

// ==========================================
// HEALTH CHECK
// ==========================================

app.get('/', (req, res) => {
    res.json({
        message: 'Welcome to SkyTrace API',
        status: 'Server is running'
    });
});

// ==========================================
// OPENSKY AUTHENTICATION TEST
// ==========================================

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

// ==========================================
// LIVE AIRCRAFT STATES
// ==========================================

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

// ==========================================
// AIRCRAFT FLIGHT HISTORY
// ==========================================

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

// ==========================================
// ACTUAL AIRCRAFT TRACK / WAYPOINTS
// ==========================================

app.get('/api/opensky/track/:icao24', async (req, res) => {
    try {
        const { icao24 } = req.params;

        if (!/^[a-fA-F0-9]{6}$/.test(icao24)) {
            return res.status(400).json({
                success: false,
                message: 'Invalid ICAO24 aircraft identifier'
            });
        }

        const track = await getAircraftTrack(icao24);

        if (!track) {
            return res.status(404).json({
                success: false,
                message: 'No aircraft track available'
            });
        }

        res.json({
            success: true,
            track
        });

    } catch (error) {
        console.error(
            'Aircraft track fetch failed:',
            error.response?.data || error.message
        );

        res.status(500).json({
            success: false,
            message: 'Failed to fetch aircraft track'
        });
    }
});

// ==========================================
// AVIATIONSTACK FLIGHT ROUTE
// ==========================================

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

// ==========================================
// HELPER: AIRPORT INFORMATION CHECK
// ==========================================

function hasAirportInformation(airport) {
    if (!airport) return false;

    return Boolean(
        airport.icao ||
        airport.iata ||
        (airport.airport && airport.airport !== 'Unknown')
    );
}

// ==========================================
// UNIFIED FLIGHT ROUTE
// AVIATIONSTACK + OPENSKY
// ==========================================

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

        const latestFlight = history
            .filter(flight =>
                flight.estDepartureAirport ||
                flight.estArrivalAirport
            )
            .sort((a, b) => b.lastSeen - a.lastSeen)[0];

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

                flightNumber:
                    aviationRoute?.flightNumber ||
                    callsign ||
                    'Unknown',

                status: aviationRoute?.status || 'Unknown',

                source
            },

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

// ==========================================
// STORE LATEST AIRCRAFT DATA
// ==========================================

let latestAircraft = [];
let isFetching = false;

// ==========================================
// FETCH AND BROADCAST AIRCRAFT POSITIONS
// ==========================================

async function updateAircraftData() {
    if (isFetching) return;

    isFetching = true;

    try {
        const aircraft = await getAircraftStates();

        latestAircraft = aircraft;

        io.emit('aircraftData', latestAircraft);

        console.log(
            `Updated ${aircraft.length} aircraft positions`
        );

    } catch (error) {
        console.error(
            'Aircraft update failed:',
            error.response?.data || error.message
        );

    } finally {
        isFetching = false;
    }
}

// ==========================================
// SOCKET.IO CONNECTION
// ==========================================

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

// ==========================================
// INITIAL FETCH + AUTOMATIC UPDATES
// ==========================================

updateAircraftData();

setInterval(updateAircraftData, 30000);

// ==========================================
// START SERVER
// ==========================================

const PORT = process.env.PORT || 5000;

server.listen(PORT, '0.0.0.0', () => {
    console.log(`SkyTrace server running on port ${PORT}`);
});
