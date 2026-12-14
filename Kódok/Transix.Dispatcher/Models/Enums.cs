namespace Transix.Dispatcher.Models
{
    public enum UserRole { Passenger = 0, Driver = 1, Dispatcher = 2, Admin = 3 }
    public enum DiscountCategory { FullPrice = 0, Student = 1, Pensioner = 2, Disabled = 3 }
    public enum TripStatus { Scheduled = 0, InTransit = 1, Completed = 2, Cancelled = 3, Delayed = 4 }
    public enum EventType { Delay = 0, Breakdown = 1, Accident = 2, Detour = 3, Other = 4 }
}