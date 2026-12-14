using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Transix.Api.Data;

namespace Transix.Api.Controllers
{
    [Authorize(Roles = "admin")]
    [Route("api/[controller]")]
    [ApiController]
    public class AuditLogsController : ControllerBase
    {
        private readonly AppDbContext _context;
        public AuditLogsController(AppDbContext context) => _context = context;

        // GET: api/auditlogs?tableName=users
        [HttpGet]
        public async Task<IActionResult> GetAuditLogs([FromQuery] string? tableName, [FromQuery] int limit = 100)
        {
            var query = _context.AuditLogs.AsQueryable();

            if (!string.IsNullOrWhiteSpace(tableName))
            {
                query = query.Where(a => a.TableName == tableName);
            }

            var logs = await query
                .OrderByDescending(a => a.ChangedAt)
                .Take(limit)
                .ToListAsync();

            return Ok(logs);
        }
    }
}