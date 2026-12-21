
const fs = require('fs');
const path = require('path');
const csv = require('csv-parser');

const inputFile = path.join(__dirname, '../data/airports.csv');
const outputFile = path.join(__dirname, '../data/airports.json');

const airports = [];

fs.createReadStream(inputFile)
    .pipe(csv())
    .on('data', (row) => {
        // Keep only airports with valid coordinates
        if (
            !row.ident ||
            !row.name ||
            !row.latitude_deg ||
            !row.longitude_deg
        ) {
            return;
        }

        // Skip closed airports
        if (row.type === 'closed') {
            return;
        }

        const airport = {
            name: row.name,
            iata: row.iata_code || null,
            icao: row.gps_code || row.ident || null,
            city: row.municipality || 'Unknown',
            country: row.iso_country || 'Unknown',
            latitude: Number(row.latitude_deg),
            longitude: Number(row.longitude_deg),
            elevation: row.elevation_ft
                ? Number(row.elevation_ft)
                : null,
            type: row.type || 'Unknown'
        };

        airports.push(airport);
    })
    .on('end', () => {
        const airportLookup = {};

        airports.forEach((airport) => {
            // Index by IATA code
            if (airport.iata) {
                airportLookup[airport.iata] = airport;
            }

            // Index by ICAO code
            if (airport.icao) {
                airportLookup[airport.icao] = airport;
            }
        });

        fs.writeFileSync(
            outputFile,
            JSON.stringify(airportLookup, null, 2)
        );

        console.log('Airport database generated successfully!');
        console.log(`Total airport records: ${airports.length}`);
        console.log(`Unique lookup keys: ${Object.keys(airportLookup).length}`);
        console.log(`Output: ${outputFile}`);
    })
    .on('error', (error) => {
        console.error('Error processing airport CSV:', error);
    });
