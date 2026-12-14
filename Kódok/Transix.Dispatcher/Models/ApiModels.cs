using System;
using System.Collections.Generic;

namespace Transix.Dispatcher.Models
{
    // --- AUTH ---
    public record LoginRequest(string Email, string Password);
    public record LoginResponse(string Token, string Email, string Role);

    // --- JÁRMŰVEK ---
    public class Vehicle
    {
        public int Id { get; set; }
        public string LicensePlate { get; set; } = string.Empty;
        public string Model { get; set; } = string.Empty;
        public int Capacity { get; set; }
        public bool IsActive { get; set; }
        public DateTime CreatedAt { get; set; }
        public string DisplayName => $"{LicensePlate} - {Model} ({Capacity} fő)";
    }
    public record CreateVehicleRequest(string LicensePlate, string Model, int Capacity);

    // --- MEGÁLLÓK & ÚTVONALAK ---
    public class Stop
    {
        public int Id { get; set; }
        public string Name { get; set; } = string.Empty;
        public string City { get; set; } = string.Empty;
        public double Latitude { get; set; }
        public double Longitude { get; set; }
        public string DisplayName => $"{City}, {Name}";
    }
    public record CreateStopRequest(string Name, string City, double Latitude, double Longitude);

    public class Route
    {
        public int Id { get; set; }
        public string RouteNumber { get; set; } = string.Empty;
        public string Name { get; set; } = string.Empty;
        public bool IsActive { get; set; }
        public string DisplayName => $"[{RouteNumber}] {Name}";
    }
    public record CreateRouteRequest(string RouteNumber, string Name);

    public class RouteStop
    {
        public int Id { get; set; }
        public int RouteId { get; set; }
        public int StopId { get; set; }
        public int StopOrder { get; set; }
        public double DistanceFromStartKm { get; set; }
        public int TravelTimeMinutes { get; set; }
    }
    public record AddRouteStopRequest(int RouteId, int StopId, int StopOrder, double DistanceFromStartKm, int TravelTimeMinutes);

    // --- JÁRATOK & ESEMÉNYEK ---
    public class Trip
    {
        public int Id { get; set; }
        public int RouteId { get; set; }
        public int VehicleId { get; set; }
        public int DriverId { get; set; }
        public DateTime ScheduledDeparture { get; set; }
        public DateTime ScheduledArrival { get; set; }
        public DateTime? ActualDeparture { get; set; }
        public DateTime? ActualArrival { get; set; }
        public double? CurrentLatitude { get; set; }
        public double? CurrentLongitude { get; set; }
        public int DelayMinutes { get; set; }
        public TripStatus Status { get; set; }

        // Segéd tulajdonságok a WPF DataGrid megjelenítéshez
        public string StatusText => Status switch
        {
            TripStatus.Scheduled => "Tervezett",
            TripStatus.InTransit => "Úton",
            TripStatus.Completed => "Teljesítve",
            TripStatus.Cancelled => "Törölve",
            TripStatus.Delayed => $"Késik (+{DelayMinutes} perc)",
            _ => "Ismeretlen"
        };
        public string GpsText => (CurrentLatitude.HasValue && CurrentLongitude.HasValue)
            ? $"{CurrentLatitude:F4}, {CurrentLongitude:F4}"
            : "Nincs GPS adat";
    }
    public record CreateTripRequest(int RouteId, int VehicleId, int DriverId, DateTime ScheduledDeparture, DateTime ScheduledArrival);

    public class TripEvent
    {
        public int Id { get; set; }
        public int TripId { get; set; }
        public int DriverId { get; set; }
        public EventType EventType { get; set; }
        public int DelayMinutesAdded { get; set; }
        public string? Description { get; set; }
        public DateTime CreatedAt { get; set; }
    }
    public record CreateTripEventRequest(int TripId, int DriverId, EventType EventType, int DelayMinutesAdded, string? Description);

    // --- FOGLALTSÁG (Telítettséghez) ---
    public class SeatReservationInfo
    {
        public int SeatId { get; set; }
        public string SeatNumber { get; set; } = string.Empty;
        public bool IsReserved { get; set; } // A API válaszától függően illesztendő
    }

    // --- DÍJSZABÁS & BÉRLETEK ---
    public class FareRate
    {
        public int Id { get; set; }
        public double MinKm { get; set; }
        public double MaxKm { get; set; }
        public decimal BasePrice { get; set; }
    }
    public record CreateFareRateRequest(double MinKm, double MaxKm, decimal BasePrice);

    public class PassType
    {
        public int Id { get; set; }
        public string Name { get; set; } = string.Empty;
        public int DurationDays { get; set; }
        public decimal Price { get; set; }
        public DiscountCategory TargetDiscount { get; set; }
        public bool IsActive { get; set; }
    }
    public record CreatePassTypeRequest(string Name, int DurationDays, decimal Price, DiscountCategory TargetDiscount);
}