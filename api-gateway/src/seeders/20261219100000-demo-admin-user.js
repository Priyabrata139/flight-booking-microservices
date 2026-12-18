'use strict';

// Demo admin login for trying the admin-only APIs locally.
// email: admin.postman@demo.com   password: admin12345
const bcrypt = require('bcryptjs');

const EMAIL = 'admin.postman@demo.com';
const PASSWORD = 'admin12345';

module.exports = {
  async up (queryInterface, Sequelize) {
    const now = new Date();
    const q = (sql, replacements) =>
      queryInterface.sequelize.query(sql, { replacements, type: Sequelize.QueryTypes.SELECT });

    const rounds = parseInt(process.env.ROUNDS || '8', 10);
    await queryInterface.bulkInsert(
      'Users',
      [{ email: EMAIL, password: bcrypt.hashSync(PASSWORD, rounds), createdAt: now, updatedAt: now }],
      { ignoreDuplicates: true }
    );

    const [user] = await q('SELECT id FROM Users WHERE email = :email', { email: EMAIL });
    const roles = await q("SELECT id FROM Roles WHERE name IN ('admin', 'customer')");
    for (const role of roles) {
      const existing = await q('SELECT id FROM User_roles WHERE userId = :userId AND roleId = :roleId', {
        userId: user.id,
        roleId: role.id,
      });
      if (!existing.length) {
        await queryInterface.bulkInsert('User_roles', [{ userId: user.id, roleId: role.id, createdAt: now, updatedAt: now }]);
      }
    }
  },

  async down (queryInterface, Sequelize) {
    const [user] = await queryInterface.sequelize.query('SELECT id FROM Users WHERE email = :email', {
      replacements: { email: EMAIL },
      type: Sequelize.QueryTypes.SELECT,
    });
    if (!user) return;
    await queryInterface.bulkDelete('User_roles', { userId: user.id });
    await queryInterface.bulkDelete('Users', { id: user.id });
  }
};
