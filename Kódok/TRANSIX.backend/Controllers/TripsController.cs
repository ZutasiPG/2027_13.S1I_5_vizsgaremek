using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Transix.Api.Data;
using Transix.Api.DTOs;
using Transix.Api.Models;

namespace Transix.Api.Controllers
{

    [Route("api/[controller]")]
    [ApiController]
    public class TripsController : ControllerBase
    {
        private readonly AppDbContext _context;

        public TripsController(AppDbContext context)
        {
            _context = context;
        }

        [HttpPost]
        [Authorize(Roles = "driver,admin,dispatcher")]
        public async Task<IActionResult> CreateTrip(CreateTripDto dto)
        {
            var trip = new Trip
            {
                RouteId = dto.RouteId,
                VehicleId = dto.VehicleId,
                DriverId = dto.DriverId,
                ScheduledDeparture = dto.ScheduledDeparture,
                ScheduledArrival = dto.ScheduledArrival,
                Status = TripStatus.scheduled
            };

            _context.Trips.Add(trip);
            await _context.SaveChangesAsync();

            return Ok(trip);
        }

        [HttpGet]
        [AllowAnonymous]
        public async Task<IActionResult> GetTrips()
        {

            var trips = await _context.Trips.ToListAsync();
            return Ok(trips);
        }
        public record UpdateLocationDto(decimal Latitude, decimal Longitude);

        // PUT: api/trips/{id}/location
        [HttpPut("{id}/location")]
        [Authorize(Roles = "driver,admin,dispatcher")]
        public async Task<IActionResult> UpdateTripLocation(ulong id, [FromBody] UpdateLocationDto dto)
        {
            var trip = await _context.Trips.FindAsync(id);
            if (trip == null) return NotFound("A menet nem található!");

            trip.CurrentLatitude = dto.Latitude;
            trip.CurrentLongitude = dto.Longitude;

            await _context.SaveChangesAsync();
            return Ok(new { message = "Pozíció frissítve", trip.Id, trip.CurrentLatitude, trip.CurrentLongitude });
        }
        // GET: api/trips/search?fromStopId=1&toStopId=5&date=2026-12-15
        [HttpGet("search")]
        [AllowAnonymous]
        public async Task<IActionResult> SearchTrips(
            [FromQuery] ulong fromStopId,
            [FromQuery] ulong toStopId,
            [FromQuery] DateTime? date)
        {
            if (fromStopId == toStopId)
                return BadRequest("Az indulási és érkezési megálló nem lehet ugyanaz!");

            var searchDate = (date ?? DateTime.Today).Date;
            var nextDay = searchDate.AddDays(1);

            // 1. Olyan útvonalak keresése, ahol mindkét megálló szerepel, és a felszállás megelőzi a leszállást
            var validRouteSegments = await (from startRs in _context.RouteStops
                                            join endRs in _context.RouteStops on startRs.RouteId equals endRs.RouteId
                                            where startRs.StopId == fromStopId
                                               && endRs.StopId == toStopId
                                               && startRs.StopOrder < endRs.StopOrder
                                            select new
                                            {
                                                startRs.RouteId,
                                                StartStopId = startRs.StopId,
                                                EndStopId = endRs.StopId,
                                                DistanceKm = endRs.DistanceFromStartKm - startRs.DistanceFromStartKm,
                                                StartOffsetMinutes = startRs.TravelTimeMinutes,
                                                EndOffsetMinutes = endRs.TravelTimeMinutes
                                            }).ToListAsync();

            if (!validRouteSegments.Any())
                return Ok(new List<object>());

            var validRouteIds = validRouteSegments.Select(s => s.RouteId).ToList();
            var fareRates = await _context.FareRates.ToListAsync();

            // 2. Adott napi járatok lekérdezése ezekre az útvonalakra
            var tripsData = await (from trip in _context.Trips
                                   join route in _context.Routes on trip.RouteId equals route.Id
                                   join vehicle in _context.Vehicles on trip.VehicleId equals vehicle.Id
                                   where validRouteIds.Contains(trip.RouteId)
                                      && trip.ScheduledDeparture >= searchDate
                                      && trip.ScheduledDeparture < nextDay
                                      && route.IsActive
                                   select new
                                   {
                                       trip,
                                       route,
                                       vehicle
                                   }).ToListAsync();

            var results = new List<object>();

            foreach (var item in tripsData)
            {
                var segment = validRouteSegments.First(s => s.RouteId == item.trip.RouteId);

                // Szakasz árának meghatározása a fareRates táblából
                var rate = fareRates.FirstOrDefault(f => segment.DistanceKm >= f.MinKm && segment.DistanceKm <= f.MaxKm);
                decimal basePrice = rate?.BasePrice ?? 0m;

                // Szabad helyek számítása (jármű kapacitása - aktív foglalások)
                var occupiedCount = await _context.Reservations
                    .CountAsync(r => r.TripId == item.trip.Id);

                results.Add(new
                {
                    TripId = item.trip.Id,
                    RouteId = item.route.Id,
                    RouteNumber = item.route.RouteNumber,
                    RouteName = item.route.Name,
                    LicensePlate = item.vehicle.LicensePlate,
                    Status = item.trip.Status,
                    DelayMinutes = item.trip.DelayMinutes,
                    StartStopId = segment.StartStopId,
                    EndStopId = segment.EndStopId,
                    SegmentDeparture = item.trip.ScheduledDeparture.AddMinutes(segment.StartOffsetMinutes),
                    SegmentArrival = item.trip.ScheduledDeparture.AddMinutes(segment.EndOffsetMinutes),
                    DistanceKm = segment.DistanceKm,
                    BasePrice = basePrice,
                    FreeSeats = Math.Max(0, (int)item.vehicle.Capacity - occupiedCount)
                });
            }

            return Ok(results.OrderBy(r => ((dynamic)r).SegmentDeparture));
        }
        // GET: api/trips/{id}/location
        [HttpGet("{id}/location")]
        [AllowAnonymous]
        public async Task<IActionResult> GetTripLocation(ulong id)
        {
            var trip = await _context.Trips
                .Where(t => t.Id == id)
                .Select(t => new
                {
                    t.Id,
                    t.CurrentLatitude,
                    t.CurrentLongitude,
                    t.DelayMinutes,
                    t.Status
                })
                .FirstOrDefaultAsync();

            if (trip == null) return NotFound("A menet nem található!");
            return Ok(trip);
        }
    }
}