'use strict';

const MODEL_NUMBER = 'airbus340';
const COLS = ['A', 'B', 'C', 'D', 'E', 'F'];

module.exports = {
  async up (queryInterface, Sequelize) {
    // look up the airplane instead of hardcoding ids, so it works on a fresh db
    const [airplanes] = await queryInterface.sequelize.query(
      'SELECT id FROM Airplanes WHERE modelNumber = :modelNumber',
      { replacements: { modelNumber: MODEL_NUMBER } }
    );
    if (!airplanes.length) return;
    const airplaneId = airplanes[0].id;

    const seats = [];
    for (let row = 1; row <= 2; row++) {
      for (const col of COLS) {
        seats.push({ airplaneId, row, col, createdAt: new Date(), updatedAt: new Date() });
      }
    }
    await queryInterface.bulkInsert('Seats', seats);
  },

  async down (queryInterface, Sequelize) {
    const [airplanes] = await queryInterface.sequelize.query(
      'SELECT id FROM Airplanes WHERE modelNumber = :modelNumber',
      { replacements: { modelNumber: MODEL_NUMBER } }
    );
    if (!airplanes.length) return;
    await queryInterface.bulkDelete('Seats', { airplaneId: airplanes[0].id });
  }
};
