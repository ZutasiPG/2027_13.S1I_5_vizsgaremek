using System.Security.Claims;
using System.Text.Json;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Transix.Api.Data;
using Transix.Api.DTOs;
using Transix.Api.Models;

namespace Transix.Api.Controllers
{
    [Authorize]
    [Route("api/[controller]")]
    [ApiController]
    public class UsersController : ControllerBase
    {
        private readonly AppDbContext _context;

        public UsersController(AppDbContext context)
        {
            _context = context;
        }

        // GET: api/users/{id}
        [HttpGet("{id}")]
        public async Task<IActionResult> GetUser(ulong id)
        {
            var currentUserId = GetCurrentUserId();
            var isAdmin = User.IsInRole("admin");

            if (!isAdmin && currentUserId != id)
                return Forbid();

            var user = await _context.Users.FindAsync(id);
            if (user == null) return NotFound("A felhasználó nem található!");

            return Ok(new
            {
                user.Id,
                user.Email,
                user.FirstName,
                user.LastName,
                user.Phone,
                Role = user.Role.ToString(),
                DiscountCategory = user.DiscountCategory.ToString(),
                user.CreatedAt,
                user.UpdatedAt
            });
        }
        // GET: api/users?role=driver
        [HttpGet]
        [Authorize(Roles = "admin,dispatcher")]
        public async Task<IActionResult> GetUsers([FromQuery] UserRole? role)
        {
            var query = _context.Users.AsQueryable();

            if (role.HasValue)
            {
                query = query.Where(u => u.Role == role.Value);
            }

            var users = await query
                .Select(u => new
                {
                    u.Id,
                    u.Email,
                    u.FirstName,
                    u.LastName,
                    FullName = $"{u.LastName} {u.FirstName}",
                    u.Phone,
                    u.Role, 
                    u.DiscountCategory
                })
                .ToListAsync();

            return Ok(users);
        }
        // GET: api/users/{id}/wallet
        [HttpGet("{id}/wallet")]
        public async Task<IActionResult> GetUserTicketsAndPasses(ulong id)
        {
            var currentUserId = GetCurrentUserId();
            var isStaff = User.IsInRole("admin") || User.IsInRole("dispatcher");

            // Csak a saját jegyeit/bérleteit láthatja, vagy admin/dispatcher
            if (!isStaff && currentUserId != id)
                return Forbid();

            var userExists = await _context.Users.AnyAsync(u => u.Id == id);
            if (!userExists)
                return NotFound("A felhasználó nem található!");

            // 1. Felhasználó jegyeinek lekérdezése (útvonal, járat és megálló adatokkal)
            var tickets = await (from t in _context.Tickets
                                 join trip in _context.Trips on t.TripId equals trip.Id
                                 join route in _context.Routes on trip.RouteId equals route.Id
                                 join startStop in _context.Stops on t.StartStopId equals startStop.Id
                                 join endStop in _context.Stops on t.EndStopId equals endStop.Id
                                 where t.UserId == id
                                 orderby t.CreatedAt descending
                                 select new
                                 {
                                     t.Id,
                                     t.TicketCode,
                                     t.Price,
                                     t.Status,
                                     t.ValidatedAt,
                                     t.CreatedAt,
                                     Trip = new
                                     {
                                         trip.Id,
                                         trip.ScheduledDeparture,
                                         trip.ScheduledArrival,
                                         trip.Status,
                                         RouteNumber = route.RouteNumber,
                                         RouteName = route.Name
                                     },
                                     StartStop = new { startStop.Id, startStop.Name, startStop.City },
                                     EndStop = new { endStop.Id, endStop.Name, endStop.City }
                                 }).ToListAsync();

            // 2. Felhasználó bérleteinek lekérdezése (bérlettípus nevével)
            var passes = await (from up in _context.UserPasses
                                join pt in _context.PassTypes on up.PassTypeId equals pt.Id
                                where up.UserId == id
                                orderby up.ValidUntil descending
                                select new
                                {
                                    up.Id,
                                    up.PassCode,
                                    up.ValidFrom,
                                    up.ValidUntil,
                                    up.Status,
                                    up.CreatedAt,
                                    PassTypeName = pt.Name,
                                    pt.DurationDays,
                                    pt.Price,
                                    pt.TargetDiscount
                                }).ToListAsync();

            return Ok(new
            {
                UserId = id,
                Tickets = tickets,
                Passes = passes
            });
        }
        // PUT: api/users/{id}
        [HttpPut("{id}")]
        public async Task<IActionResult> UpdateUser(ulong id, UpdateUserDto dto)
        {
            var currentUserId = GetCurrentUserId();
            var isAdmin = User.IsInRole("admin");

            // Jogosultság ellenőrzése: saját profil vagy admin
            if (!isAdmin && currentUserId != id)
                return Forbid();

            var user = await _context.Users.FindAsync(id);
            if (user == null) return NotFound("A felhasználó nem található!");

            // Régi állapot rögzítése az auditLog számára (jelszó hash kihagyásával)
            var oldState = new
            {
                user.Email,
                user.FirstName,
                user.LastName,
                user.Phone,
                Role = user.Role.ToString(),
                DiscountCategory = user.DiscountCategory.ToString()
            };

            // E-mail egyediség ellenőrzése, ha változott
            if (!string.IsNullOrWhiteSpace(dto.Email) && dto.Email != user.Email)
            {
                bool emailExists = await _context.Users.AnyAsync(u => u.Email == dto.Email && u.Id != id);
                if (emailExists)
                    return BadRequest("Ez az e-mail cím már foglalt!");

                user.Email = dto.Email;
            }

            if (!string.IsNullOrWhiteSpace(dto.FirstName))
                user.FirstName = dto.FirstName;

            if (!string.IsNullOrWhiteSpace(dto.LastName))
                user.LastName = dto.LastName;

            if (dto.Phone != null)
                user.Phone = dto.Phone;

            // Jelszó módosítása, ha megadták
            bool passwordChanged = false;
            if (!string.IsNullOrWhiteSpace(dto.NewPassword))
            {
                user.PasswordHash = BCrypt.Net.BCrypt.HashPassword(dto.NewPassword);
                passwordChanged = true;
            }

            // Szerepkör és kedvezmény kategória módosítása (csak Adminnak)
            if (isAdmin)
            {
                if (dto.Role.HasValue)
                    user.Role = dto.Role.Value;

                if (dto.DiscountCategory.HasValue)
                    user.DiscountCategory = dto.DiscountCategory.Value;
            }
            else if (dto.Role.HasValue || dto.DiscountCategory.HasValue)
            {
                return StatusCode(403, "A szerepkör és a kedvezmény kategória módosításához adminisztrátori jogosultság szükséges!");
            }

            user.UpdatedAt = DateTime.Now;

            // Új állapot rögzítése az auditLog számára
            var newState = new
            {
                user.Email,
                user.FirstName,
                user.LastName,
                user.Phone,
                Role = user.Role.ToString(),
                DiscountCategory = user.DiscountCategory.ToString(),
                PasswordChanged = passwordChanged
            };

            // AuditLog bejegyzés létrehozása
            var auditEntry = new AuditLog
            {
                TableName = "users",
                RecordKey = user.Id.ToString(),
                OperationType = AuditOperationType.UPDATE,
                OldData = JsonSerializer.Serialize(oldState),
                NewData = JsonSerializer.Serialize(newState),
                ChangedBy = currentUserId,
                ChangedAt = DateTime.Now
            };

            _context.AuditLogs.Add(auditEntry);
            await _context.SaveChangesAsync();

            return Ok(new
            {
                message = "Felhasználói adatok sikeresen frissítve!",
                user = new
                {
                    user.Id,
                    user.Email,
                    user.FirstName,
                    user.LastName,
                    user.Phone,
                    Role = user.Role.ToString(),
                    DiscountCategory = user.DiscountCategory.ToString(),
                    user.UpdatedAt
                }
            });
        }
        // GET: api/tickets/my
        [HttpGet("/api/tickets/my")]
        [Authorize]
        public async Task<IActionResult> GetMyTickets()
        {
            var currentUserId = GetCurrentUserId();
            if (currentUserId == null) return Unauthorized();

            var tickets = await (from t in _context.Tickets
                                 join trip in _context.Trips on t.TripId equals trip.Id
                                 join route in _context.Routes on trip.RouteId equals route.Id
                                 join startStop in _context.Stops on t.StartStopId equals startStop.Id
                                 join endStop in _context.Stops on t.EndStopId equals endStop.Id
                                 // Left join a helyfoglalásra és az ülésre, hogy akkor is visszaadja a jegyet, ha nincs ülőhely
                                 join res in _context.Reservations on t.Id equals res.TicketId into resGroup
                                 from r in resGroup.DefaultIfEmpty()
                                 join seat in _context.Seats on r.SeatId equals seat.Id into seatGroup
                                 from s in seatGroup.DefaultIfEmpty()
                                 where t.UserId == currentUserId.Value
                                 orderby t.CreatedAt descending
                                 select new
                                 {
                                     t.Id,
                                     t.TicketCode,
                                     t.Price,
                                     t.Status,
                                     t.ValidatedAt,
                                     t.CreatedAt,
                                     SeatNumber = s != null ? s.SeatNumber : null,
                                     Trip = new
                                     {
                                         trip.Id,
                                         trip.ScheduledDeparture,
                                         trip.ScheduledArrival,
                                         trip.Status,
                                         RouteNumber = route.RouteNumber,
                                         RouteName = route.Name
                                     },
                                     StartStop = startStop.Name,
                                     EndStop = endStop.Name
                                 }).ToListAsync();

            return Ok(tickets);
        }

        // GET: api/passes/my
        [HttpGet("/api/passes/my")]
        [Authorize]
        public async Task<IActionResult> GetMyPasses()
        {
            var currentUserId = GetCurrentUserId();
            if (currentUserId == null) return Unauthorized();

            var passes = await (from up in _context.UserPasses
                                join pt in _context.PassTypes on up.PassTypeId equals pt.Id
                                where up.UserId == currentUserId.Value
                                orderby up.ValidUntil descending
                                select new
                                {
                                    up.Id,
                                    up.PassCode,
                                    up.ValidFrom,
                                    up.ValidUntil,
                                    up.Status,
                                    PassTypeName = pt.Name,
                                    pt.DurationDays,
                                    pt.Price
                                }).ToListAsync();

            return Ok(passes);
        }
        private ulong? GetCurrentUserId()
        {
            var idClaim = User.FindFirst(ClaimTypes.NameIdentifier)?.Value;
            return ulong.TryParse(idClaim, out var userId) ? userId : null;
        }
    }
}