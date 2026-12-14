using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Transix.Api.Data;
using Transix.Api.DTOs;
using Transix.Api.Models;

namespace Transix.Api.Controllers
{
    [Authorize(Roles = "admin,dispatcher")]
    [Route("api/[controller]")]
    [ApiController]
    public class VehiclesController : ControllerBase
    {
        private readonly AppDbContext _context;

        public VehiclesController(AppDbContext context)
        {
            _context = context;
        }

        [HttpPost]
        public async Task<IActionResult> CreateVehicle(CreateVehicleDto dto)
        {
            var vehicle = new Vehicle
            {
                LicensePlate = dto.LicensePlate,
                Model = dto.Model,
                Capacity = dto.Capacity,
                IsActive = true,
                CreatedAt = DateTime.Now
            };

            _context.Vehicles.Add(vehicle);
            await _context.SaveChangesAsync();

            return Ok(vehicle);
        }
        public record UpdateVehicleDto(string LicensePlate, string Model, uint Capacity, bool IsActive);

        // PUT: api/vehicles/{id}
        [HttpPut("{id}")]
        [Authorize(Roles = "admin,dispatcher")]
        public async Task<IActionResult> UpdateVehicle(ulong id, [FromBody] UpdateVehicleDto dto)
        {
            var vehicle = await _context.Vehicles.FindAsync(id);
            if (vehicle == null) return NotFound("A jármű nem található!");

            var oldData = System.Text.Json.JsonSerializer.Serialize(vehicle);

            vehicle.LicensePlate = dto.LicensePlate;
            vehicle.Model = dto.Model;
            vehicle.Capacity = dto.Capacity;
            vehicle.IsActive = dto.IsActive;

            var newData = System.Text.Json.JsonSerializer.Serialize(vehicle);
            var userIdClaim = User.FindFirst(System.Security.Claims.ClaimTypes.NameIdentifier)?.Value;

            _context.AuditLogs.Add(new AuditLog
            {
                TableName = "vehicles",
                RecordKey = vehicle.Id.ToString(),
                OperationType = AuditOperationType.UPDATE,
                OldData = oldData,
                NewData = newData,
                ChangedBy = ulong.TryParse(userIdClaim, out var uid) ? uid : null,
                ChangedAt = DateTime.Now
            });

            await _context.SaveChangesAsync();
            return Ok(vehicle);
        }
        [HttpGet]
        public async Task<IActionResult> GetVehicles()
        {
            var vehicles = await _context.Vehicles.ToListAsync();
            return Ok(vehicles);
        }
    }
}