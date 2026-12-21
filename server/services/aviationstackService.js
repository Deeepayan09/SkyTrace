
const axios = require('axios');

async function getFlightRoute(callsign) {
    try {
        const normalizedCallsign = callsign
            ?.trim()
            .replace(/\s+/g, '');

        if (!normalizedCallsign) {
            return null;
        }

        const response = await axios.get(
            'https://api.aviationstack.com/v1/flights',
            {
                params: {
                    access_key: process.env.APILAYER_ACCESS_KEY,
                    flight_icao: normalizedCallsign
                },
                timeout: 10000
            }
        );

        const flights = response.data.data || [];

        if (flights.length === 0) {
            console.log(
                `No Aviationstack route found for ${normalizedCallsign}`
            );
            return null;
        }

        const flight = flights.find(item =>
            item.flight?.icao?.trim().toUpperCase() ===
            normalizedCallsign.toUpperCase()
        );

        if (!flight) {
            console.log(
                `No exact Aviationstack match for ${normalizedCallsign}`
            );
            return null;
        }

        return {
            flightNumber:
                flight.flight?.iata ||
                flight.flight?.icao ||
                normalizedCallsign,

            callsign: flight.flight?.icao || normalizedCallsign,

            airline: flight.airline?.name || 'Unknown',

            aircraft: {
                registration:
                    flight.aircraft?.registration || null,

                iata:
                    flight.aircraft?.iata || null,

                icao:
                    flight.aircraft?.icao || null
            },

            departure: {
                airport: flight.departure?.airport || 'Unknown',
                iata: flight.departure?.iata || null,
                icao: flight.departure?.icao || null,
                timezone: flight.departure?.timezone || null
            },

            arrival: {
                airport: flight.arrival?.airport || 'Unknown',
                iata: flight.arrival?.iata || null,
                icao: flight.arrival?.icao || null,
                timezone: flight.arrival?.timezone || null
            },

            status: flight.flight_status || 'Unknown',
            source: 'Aviationstack'
        };

    } catch (error) {
        console.error(
            'Aviationstack error:',
            error.response?.data || error.message
        );

        throw error;
    }
}

module.exports = { getFlightRoute };
