// Add these two endpoints to your ASP.NET API (e.g. in TicketsController / PassesController).
// Adjust _db / entity / property names to your DbContext.
[Authorize]
[HttpGet("user/{userId}")]               // GET /api/Tickets/user/{userId}
public async Task<IActionResult> GetUserTickets(long userId)
{
    var list = await _db.Tickets.Where(t => t.UserId == userId)
        .OrderByDescending(t => t.CreatedAt)
        .Select(t => new { t.Id, t.TicketCode, t.TripId, t.StartStopId, t.EndStopId, t.Price, t.Status, t.CreatedAt })
        .ToListAsync();
    return Ok(list);
}

[Authorize]
[HttpGet("user/{userId}")]               // GET /api/Passes/user/{userId}
public async Task<IActionResult> GetUserPasses(long userId)
{
    var list = await _db.UserPasses.Where(p => p.UserId == userId)
        .OrderByDescending(p => p.CreatedAt)
        .Select(p => new { p.Id, p.PassCode, p.PassTypeId, PassType = new { p.PassType.Name }, p.ValidFrom, p.ValidUntil, p.Status })
        .ToListAsync();
    return Ok(list);
}

// ---------------------------------------------------------------
// UTAS-OLDALI NYILVÁNOS (VAGY CSAK BEJELENTKEZÉST KÉRŐ) VÉGPONTOK
// A meglévő admin/dispatcher végpontok érintetlenek maradnak.
// ---------------------------------------------------------------

// PassTypesController
[AllowAnonymous]                          // vagy [Authorize], ha csak bejelentkezett utasoknak
[HttpGet("active")]                       // GET /api/PassTypes/active
public async Task<IActionResult> GetActivePassTypes() =>
    Ok(await _db.PassTypes.Where(p => p.IsActive).OrderBy(p => p.Price).ToListAsync());

// FareRatesController
[AllowAnonymous]
[HttpGet("public")]                       // GET /api/FareRates/public
public async Task<IActionResult> GetPublicFares() =>
    Ok(await _db.FareRates.OrderBy(f => f.MinKm).ToListAsync());

// TripsController – a megállókat is tartalmazza, hogy a kliens tudjon közbülső megállóra is keresni
[AllowAnonymous]
[HttpGet("public")]                       // GET /api/Trips/public
public async Task<IActionResult> GetPublicTrips() =>
    Ok(await _db.Trips
        .Where(t => t.Status != TripStatus.cancelled)
        .Select(t => new {
            t.Id, t.RouteId, t.ScheduledDeparture, t.ScheduledArrival, t.DelayMinutes, t.Status,
            Route = new { t.Route.Id, t.Route.RouteNumber, t.Route.Name,
                RouteStops = t.Route.RouteStops.OrderBy(rs => rs.StopOrder).Select(rs => new {
                    rs.StopId, rs.StopOrder, rs.DistanceFromStartKm, rs.TravelTimeMinutes,
                    Stop = new { rs.Stop.Id, rs.Stop.Name, rs.Stop.City } }) },
            Vehicle = new { t.Vehicle.LicensePlate, t.Vehicle.Capacity } })
        .ToListAsync());
