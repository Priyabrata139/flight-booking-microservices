const CrudRepository = require("../repositories/crud-repository");

const { Sequelize } = require("sequelize");
const { flights, Airplane, Airport, City } = require("../models");
const AppError = require("../utils/errors/app-error");
const { StatusCodes } = require("http-status-codes");
const db = require("../models");
const { addRowLockOnFlights } = require("./queries");

class FlightRepository extends CrudRepository {
  constructor() {
    super(flights);
  }

  async getAllFlights(filter, sort) {
    const response = await flights.findAll({
      where: filter,
      order: sort,
      include: [
        {
          model: Airplane,
        },
        {
          model: Airport,
          as: "departureAirport",
          include: {
            model: City,
          },
        },
        {
          model: Airport,
          as: "arrivalAirport",
          include: {
            model: City,
          },
        },
      ],
    });
    return response;
  }

  async updateRemainingSeats(flightId, seats, dec = true) {
    const t = await db.sequelize.transaction();
    try {
      // Pessimistic lock: SELECT ... FOR UPDATE inside the same transaction, so a
      // concurrent booking for this flight waits here until we commit/rollback.
      await db.sequelize.query(addRowLockOnFlights(), {
        replacements: { flightId },
        transaction: t,
      });
      const flight = await flights.findByPk(flightId, { transaction: t });
      if (!flight) {
        throw new AppError("Can't find the flight", StatusCodes.NOT_FOUND);
      }

      let flag = dec == "true" || dec == true ? true : false;
      if (flag) {
        // re-check availability while holding the lock (prevents overselling)
        if (flight.totalSeats < seats) {
          throw new AppError("Not enough seats available", StatusCodes.BAD_REQUEST);
        }
        await flight.decrement("totalSeats", { by: seats, transaction: t });
      } else {
        await flight.increment("totalSeats", { by: seats, transaction: t });
      }
      await t.commit();

      return flight;
    } catch (error) {
      await t.rollback();
      throw error;
    }
  }
}

module.exports = FlightRepository;
