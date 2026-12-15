using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Transix.Api.Data;
using Transix.Api.DTOs;
using Transix.Api.Models;
using Route = Transix.Api.Models.Route;

namespace Transix.Api.Controllers
{
    [Route("api/[controller]")]
    [ApiController]
    public class RoutesController : ControllerBase
    {
        private readonly AppDbContext _context;

        public RoutesController(AppDbContext context)
        {
            _context = context;
        }

        [HttpPost("stops")]
        public async Task<IActionResult> CreateStop(CreateStopDto dto)
        {
            var stop = new Stop
            {
                Name = dto.Name,
                City = dto.City,
                Latitude = dto.Latitude,
                Longitude = dto.Longitude,
                CreatedAt = DateTime.Now
            };

            _context.Stops.Add(stop);
            await _context.SaveChangesAsync();

            return Ok(stop);
        }
        // GET: api/routes
        [HttpGet]
        [AllowAnonymous]
        public async Task<IActionResult> GetRoutes([FromQuery] bool? onlyActive)
        {
            var query = _context.Routes.AsQueryable();

            if (onlyActive == true)
            {
                query = query.Where(r => r.IsActive);
            }
            var routes = await query
                .Select(r => new
                {
                    r.Id,
                    r.RouteNumber,
                    r.Name,
                    r.IsActive
                })
                .ToListAsync();

            return Ok(routes);
        }
        [HttpGet("stops")]
        public async Task<IActionResult> GetStops()
        {
            var stops = await _context.Stops.ToListAsync();
            return Ok(stops);
        }
        // GET: api/routes/{routeId}/stops
        [HttpGet("{routeId}/stops")]
        [AllowAnonymous]
        public async Task<IActionResult> GetStopsByRoute(ulong routeId)
        {
            var routeExists = await _context.Routes.AnyAsync(r => r.Id == routeId);
            if (!routeExists)
                return NotFound("Az útvonal nem található!");

            var routeStops = await _context.RouteStops
                .Where(rs => rs.RouteId == routeId)
                .Join(_context.Stops,
                      rs => rs.StopId,
                      s => s.Id,
                      (rs, s) => new
                      {
                          rs.RouteId,
                          rs.StopId,
                          rs.StopOrder,
                          rs.DistanceFromStartKm,
                          rs.TravelTimeMinutes,
                          StopName = s.Name,
                          s.City,
                          s.Latitude,
                          s.Longitude
                      })
                .OrderBy(x => x.StopOrder)
                .ToListAsync();

            return Ok(routeStops);
        }
        [HttpPost]
        public async Task<IActionResult> CreateRoute(CreateRouteDto dto)
        {
            var route = new Route
            {
                RouteNumber = dto.RouteNumber,
                Name = dto.Name,
                IsActive = true
            };

            _context.Routes.Add(route);
            await _context.SaveChangesAsync();

            return Ok(route);
        }

        [HttpPost("add-stop")]
        public async Task<IActionResult> AddStopToRoute(AddRouteStopDto dto)
        {
            var routeStop = new RouteStop
            {
                RouteId = dto.RouteId,
                StopId = dto.StopId,
                StopOrder = dto.StopOrder,
                DistanceFromStartKm = dto.DistanceFromStartKm,
                TravelTimeMinutes = dto.TravelTimeMinutes
            };

            _context.RouteStops.Add(routeStop);
            await _context.SaveChangesAsync();

            return Ok(routeStop);
        }
    }
}