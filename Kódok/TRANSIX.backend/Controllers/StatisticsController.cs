using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Transix.Api.Data;

namespace Transix.Api.Controllers
{
    [Authorize(Roles = "admin,dispatcher")]
    [Route("api/[controller]")]
    [ApiController]
    public class StatisticsController : ControllerBase
    {
        private readonly AppDbContext _context;
        public StatisticsController(AppDbContext context) => _context = context;

        // GET: api/statistics
        [HttpGet]
        public async Task<IActionResult> GetDashboardStatistics([FromQuery] DateTime? from, [FromQuery] DateTime? to)
        {
            var startDate = from ?? DateTime.Today.AddDays(-30);
            var endDate = to ?? DateTime.Now;

            var ticketsQuery = _context.Tickets
                .Where(t => t.CreatedAt >= startDate && t.CreatedAt <= endDate);

            var totalTicketsSold = await ticketsQuery.CountAsync();
            var validatedTickets = await ticketsQuery.CountAsync(t => t.ValidatedAt != null);
            var ticketRevenue = await ticketsQuery.SumAsync(t => (decimal?)t.Price) ?? 0m;

            // UserPasses és PassTypes összekapcsolása külső kulcs alapján
            var passesQuery = _context.UserPasses
                .Where(p => p.CreatedAt >= startDate && p.CreatedAt <= endDate)
                .Join(_context.PassTypes,
                      up => up.PassTypeId,
                      pt => pt.Id,
                      (up, pt) => new { up.Id, pt.Price });

            var totalPassesSold = await passesQuery.CountAsync();
            var passRevenue = await passesQuery.SumAsync(p => (decimal?)p.Price) ?? 0m;

            return Ok(new
            {
                Period = new { From = startDate, To = endDate },
                TotalTicketsSold = totalTicketsSold,
                ValidatedTickets = validatedTickets,
                TicketRevenue = ticketRevenue,
                TotalPassesSold = totalPassesSold,
                PassRevenue = passRevenue,
                TotalRevenue = ticketRevenue + passRevenue
            });
        }
    }
}