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
    }
}