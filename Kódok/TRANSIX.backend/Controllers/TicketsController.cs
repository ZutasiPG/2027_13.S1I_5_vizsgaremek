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
    public class TicketsController : ControllerBase
    {
        private readonly AppDbContext _context;

        public TicketsController(AppDbContext context)
        {
            _context = context;
        }

        [HttpPost("buy")]
        public async Task<IActionResult> BuyTicket(BuyTicketDto dto)
        {
            var user = await _context.Users.FindAsync(dto.UserId);
            if (user == null) return NotFound("A felhasználó nem található!");

            var trip = await _context.Trips.FindAsync(dto.TripId);
            if (trip == null) return NotFound("A járat nem található!");

            var startRouteStop = await _context.RouteStops
                .FirstOrDefaultAsync(rs => rs.RouteId == trip.RouteId && rs.StopId == dto.StartStopId);
            var endRouteStop = await _context.RouteStops
                .FirstOrDefaultAsync(rs => rs.RouteId == trip.RouteId && rs.StopId == dto.EndStopId);

            if (startRouteStop == null || endRouteStop == null)
                return BadRequest("Érvénytelen megállók a kiválasztott útvonalon!");

            decimal distanceKm = Math.Abs(endRouteStop.DistanceFromStartKm - startRouteStop.DistanceFromStartKm);

            var fareRate = await _context.FareRates
                .FirstOrDefaultAsync(f => distanceKm >= f.MinKm && distanceKm <= f.MaxKm);

            decimal basePrice = fareRate?.BasePrice ?? (distanceKm * 50);

            decimal discountMultiplier = user.DiscountCategory switch
            {
                DiscountCategory.student => 0.5m,
                DiscountCategory.pensioner => 0.5m,
                DiscountCategory.disabled => 0.1m,
                _ => 1.0m
            };

            var ticket = new Ticket
            {
                TicketCode = "TICK-" + Guid.NewGuid().ToString()[..8].ToUpper(),
                UserId = dto.UserId,
                TripId = dto.TripId,
                StartStopId = dto.StartStopId,
                EndStopId = dto.EndStopId,
                Price = Math.Round(basePrice * discountMultiplier, 0),
                Status = TicketStatus.purchased,
                CreatedAt = DateTime.Now
            };

            _context.Tickets.Add(ticket);
            await _context.SaveChangesAsync();
            
            return Ok(ticket);
        }

        [HttpPost("validate")]
        public async Task<IActionResult> ValidateTicket(ValidateTicketDto dto)
        {
            var ticket = await _context.Tickets.FirstOrDefaultAsync(t => t.TicketCode == dto.TicketCode);
            if (ticket == null) return NotFound("Érvénytelen jegykód!");

            if (ticket.Status == TicketStatus.validated)
                return BadRequest("A jegyet már korábban érvényesítették!");

            if (ticket.Status == TicketStatus.expired || ticket.Status == TicketStatus.cancelled)
                return BadRequest("A jegy már nem használható fel!");

            ticket.Status = TicketStatus.validated;
            ticket.ValidatedAt = DateTime.Now;
            ticket.ValidatedByDriverId = dto.DriverId;

            await _context.SaveChangesAsync();

            return Ok(new { message = "Sikeres jegyérvényesítés!", ticketCode = ticket.TicketCode });
        }
        // POST: api/tickets/{id}/cancel
        [HttpPost("{id}/cancel")]
        [Authorize]
        public async Task<IActionResult> CancelTicket(ulong id)
        {
            var userIdClaim = User.FindFirst(System.Security.Claims.ClaimTypes.NameIdentifier)?.Value;
            if (!ulong.TryParse(userIdClaim, out var currentUserId))
                return Unauthorized();

            var isStaff = User.IsInRole("admin") || User.IsInRole("dispatcher");

            var ticket = await _context.Tickets.FindAsync(id);
            if (ticket == null) return NotFound("A jegy nem található!");

            if (!isStaff && ticket.UserId != currentUserId)
                return Forbid();

            if (ticket.ValidatedAt != null || ticket.Status.ToString().Equals("validated", StringComparison.OrdinalIgnoreCase))
                return BadRequest("A felhasznált jegy már nem mondható le!");

            if (ticket.Status.ToString().Equals("cancelled", StringComparison.OrdinalIgnoreCase))
                return BadRequest("A jegy már le van mondva!");

            // 1. Helyfoglalás törlése, hogy más lefoglalhassa az ülést
            var reservation = await _context.Reservations.FirstOrDefaultAsync(r => r.TicketId == ticket.Id);
            if (reservation != null)
            {
                _context.Reservations.Remove(reservation);
            }

            // 2. Státusz átállítása 'cancelled'-re (így megmarad a "Lemondott" fülön!)
            // Írd át a saját TicketStatus enumod megfelelő értékére (pl. TicketStatus.Cancelled vagy TicketStatus.cancelled)
            ticket.Status = Enum.Parse<TicketStatus>("cancelled", ignoreCase: true);

            // 3. Értesítés létrehozása a notifications táblában
            _context.Notifications.Add(new Notification
            {
                UserId = ticket.UserId,
                Title = "Jegy lemondva",
                Message = $"A(z) {ticket.TicketCode} kódú jegyedet sikeresen lemondtad.",
                Type = Enum.Parse<NotificationType>("ticket", ignoreCase: true), // Írd át a saját NotificationType enumodra!
                IsRead = false,
                CreatedAt = DateTime.Now
            });

            await _context.SaveChangesAsync();
            return Ok(new { message = "A jegy sikeresen lemondva!" });
        }
        
    }
}