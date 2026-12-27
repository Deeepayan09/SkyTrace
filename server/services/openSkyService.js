
const axios = require('axios');

const TOKEN_URL =
    'https://auth.opensky-network.org/auth/realms/opensky-network/protocol/openid-connect/token';

const API_BASE_URL = 'https://opensky-network.org/api';

let accessToken = null;
let tokenExpiry = null;

// Get OpenSky access token
async function getAccessToken() {
    if (accessToken && tokenExpiry && Date.now() < tokenExpiry) {
        return accessToken;
    }

    try {
        const params = new URLSearchParams();

        params.append('grant_type', 'client_credentials');
        params.append('client_id', process.env.OPENSKY_CLIENT_ID);
        params.append('client_secret', process.env.OPENSKY_CLIENT_SECRET);

        const response = await axios.post(TOKEN_URL, params, {
            timeout: 15000,
            headers: {
                'Content-Type': 'application/x-www-form-urlencoded'
            }
        });

        accessToken = response.data.access_token;

        const expiresIn = response.data.expires_in || 1800;
        tokenExpiry = Date.now() + (expiresIn - 60) * 1000;

        console.log('OpenSky authentication successful');

        return accessToken;

    } catch (error) {
        accessToken = null;
        tokenExpiry = null;

        console.error(
            'OpenSky authentication failed:',
            error.response?.data || error.message
        );

        throw error;
    }
}

// Common authenticated request helper
async function openSkyRequest(endpoint, params = {}) {
    const token = await getAccessToken();

    return axios.get(`${API_BASE_URL}${endpoint}`, {
        params,
        headers: {
            Authorization: `Bearer ${token}`
        },
        timeout: 15000
    });
}

// Fetch live aircraft positions across India
async function getAircraftStates() {
    const response = await openSkyRequest('/states/all', {
        lamin: 6.5,
        lomin: 68,
        lamax: 35.5,
        lomax: 97.5
    });

    const states = response.data.states || [];

    return states
        .filter(state =>
            state[5] !== null &&
            state[6] !== null
        )
        .map(state => ({
            icao24: state[0],
            callsign: state[1]?.trim() || 'Unknown',
            country: state[2],
            longitude: state[5],
            latitude: state[6],
            altitude: state[7],
            onGround: state[8],
            velocity: state[9],
            heading: state[10],
            verticalRate: state[11]
        }));
}

// Fetch recent flight history for an aircraft
async function getAircraftFlights(icao24) {
    const end = Math.floor(Date.now() / 1000);
    const begin = end - (24 * 60 * 60);

    try {
        const response = await openSkyRequest(
            '/flights/aircraft',
            {
                icao24: icao24.toLowerCase(),
                begin,
                end
            }
        );

        return response.data || [];

    } catch (error) {
        if (error.response?.status === 404) {
            return [];
        }

        console.error(
            'OpenSky flight history error:',
            error.response?.data || error.message
        );

        throw error;
    }
}

// Fetch actual recorded aircraft trajectory
async function getAircraftTrack(icao24, time = 0) {
    if (!/^[a-fA-F0-9]{6}$/.test(icao24)) {
        throw new Error('Invalid ICAO24 aircraft identifier');
    }

    try {
        const response = await openSkyRequest('/tracks/all', {
            icao24: icao24.toLowerCase(),
            time
        });

        const track = response.data;

        if (!track || !Array.isArray(track.path)) {
            return null;
        }

        // Convert OpenSky waypoint arrays into readable objects
        const waypoints = track.path
            .filter(point =>
                point[1] !== null &&
                point[2] !== null &&
                Number.isFinite(Number(point[1])) &&
                Number.isFinite(Number(point[2]))
            )
            .map(point => ({
                time: point[0],
                latitude: point[1],
                longitude: point[2],
                altitude: point[3],
                heading: point[4],
                onGround: point[5]
            }));

        return {
            icao24: track.icao24,
            callsign: track.calllsign?.trim() || null,
            startTime: track.startTime,
            endTime: track.endTime,
            totalWaypoints: waypoints.length,
            path: waypoints
        };

    } catch (error) {
        if (error.response?.status === 404) {
            return null;
        }

        console.error(
            'OpenSky aircraft track error:',
            error.response?.data || error.message
        );

        throw error;
    }
}

module.exports = {
    getAccessToken,
    getAircraftStates,
    getAircraftFlights,
    getAircraftTrack
};
