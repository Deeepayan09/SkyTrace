
const axios = require('axios');

const TOKEN_URL =
    'https://auth.opensky-network.org/auth/realms/opensky-network/protocol/openid-connect/token';

let accessToken = null;
let tokenExpiry = null;

async function getAccessToken() {
    // Reuse the token if it is still valid
    if (accessToken && tokenExpiry && Date.now() < tokenExpiry) {
        return accessToken;
    }

    try {
        const params = new URLSearchParams();

        params.append('grant_type', 'client_credentials');
        params.append('client_id', process.env.OPENSKY_CLIENT_ID);
        params.append('client_secret', process.env.OPENSKY_CLIENT_SECRET);

        const response = await axios.post(TOKEN_URL, params, {
            headers: {
                'Content-Type': 'application/x-www-form-urlencoded'
            }
        });

        accessToken = response.data.access_token;

        // Refresh 60 seconds before actual expiry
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

// Fetch live aircraft positions across India
async function getAircraftStates() {
    const token = await getAccessToken();

    const response = await axios.get(
        'https://opensky-network.org/api/states/all',
        {
            params: {
                // Approximate bounding box covering India
                lamin: 6.5,
                lomin: 68,
                lamax: 35.5,
                lomax: 97.5
            },
            headers: {
                Authorization: `Bearer ${token}`
            }
        }
    );

    const states = response.data.states || [];

    return states
        .filter(state => state[5] !== null && state[6] !== null)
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
    const token = await getAccessToken();

    const end = Math.floor(Date.now() / 1000);
    const begin = end - (24 * 60 * 60);

    try {
        const response = await axios.get(
            'https://opensky-network.org/api/flights/aircraft',
            {
                params: {
                    icao24: icao24.toLowerCase(),
                    begin,
                    end
                },
                headers: {
                    Authorization: `Bearer ${token}`
                }
            }
        );

        return response.data;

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

module.exports = {
    getAccessToken,
    getAircraftStates,
    getAircraftFlights
};
