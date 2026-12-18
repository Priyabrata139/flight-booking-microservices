'use strict';

// Demo data so the project can be tried right after setup:
// 3 cities, 3 airports and a few flights between them.

const cities = ['Kolkata', 'Delhi', 'Mumbai'];

const airports = [
  { name: 'Netaji Subhas Chandra Bose Intl', code: 'CCU', city: 'Kolkata' },
  { name: 'Indira Gandhi Intl', code: 'DEL', city: 'Delhi' },
  { name: 'Chhatrapati Shivaji Maharaj Intl', code: 'BOM', city: 'Mumbai' },
];

const flights = [
  { flightNumber: 'AI101', from: 'CCU', to: 'DEL', dep: '2027-01-10T00:30:00Z', arr: '2027-01-10T03:00:00Z', price: 5500, gate: 'G4', seats: 180 },
  { flightNumber: 'AI102', from: 'CCU', to: 'DEL', dep: '2027-01-10T08:00:00Z', arr: '2027-01-10T10:30:00Z', price: 6200, gate: 'G2', seats: 180 },
  { flightNumber: '6E201', from: 'DEL', to: 'BOM', dep: '2027-01-11T05:00:00Z', arr: '2027-01-11T07:10:00Z', price: 4800, gate: 'B7', seats: 150 },
  { flightNumber: '6E202', from: 'BOM', to: 'CCU', dep: '2027-01-12T13:00:00Z', arr: '2027-01-12T15:45:00Z', price: 5900, gate: 'C1', seats: 150 },
];

module.exports = {
  async up (queryInterface, Sequelize) {
    const now = new Date();
    const q = (sql, replacements) =>
      queryInterface.sequelize.query(sql, { replacements, type: Sequelize.QueryTypes.SELECT });

    await queryInterface.bulkInsert(
      'Cities',
      cities.map((name) => ({ name, createdAt: now, updatedAt: now })),
      { ignoreDuplicates: true }
    );

    const cityRows = await q('SELECT id, name FROM Cities WHERE name IN (:names)', { names: cities });
    const cityId = Object.fromEntries(cityRows.map((c) => [c.name, c.id]));
    await queryInterface.bulkInsert(
      'Airports',
      airports.map((a) => ({ name: a.name, code: a.code, cityId: cityId[a.city], createdAt: now, updatedAt: now })),
      { ignoreDuplicates: true }
    );

    const [airplane] = await q('SELECT id FROM Airplanes ORDER BY id LIMIT 1');
    if (!airplane) return;
    await queryInterface.bulkInsert(
      'flights',
      flights.map((f) => ({
        flightNumber: f.flightNumber,
        airplaneId: airplane.id,
        departureAirportId: f.from,
        arrivalAirportId: f.to,
        departureTime: new Date(f.dep),
        arrivalTime: new Date(f.arr),
        price: f.price,
        boardingGate: f.gate,
        totalSeats: f.seats,
        createdAt: now,
        updatedAt: now,
      })),
      { ignoreDuplicates: true }
    );
  },

  async down (queryInterface, Sequelize) {
    const { Op } = Sequelize;
    await queryInterface.bulkDelete('flights', { flightNumber: { [Op.in]: flights.map((f) => f.flightNumber) } });
    await queryInterface.bulkDelete('Airports', { code: { [Op.in]: airports.map((a) => a.code) } });
    await queryInterface.bulkDelete('Cities', { name: { [Op.in]: cities } });
  }
};
