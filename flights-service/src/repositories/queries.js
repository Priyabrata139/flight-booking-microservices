function addRowLockOnFlights() {
    // parameterized (:flightId) to avoid SQL injection from the URL param
    return `SELECT * from flights WHERE flights.id = :flightId FOR UPDATE;`
}

module.exports = {
    addRowLockOnFlights
}
