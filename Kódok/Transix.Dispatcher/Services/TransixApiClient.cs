using System;
using System.Collections.Generic;
using System.Net.Http;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using System.Threading.Tasks;
using Transix.Dispatcher.Models;

namespace Transix.Dispatcher.Services
{
    public class TransixApiClient
    {
        private readonly HttpClient _http;
        private readonly JsonSerializerOptions _jsonOptions = new()
        {
            PropertyNamingPolicy = JsonNamingPolicy.CamelCase,
            PropertyNameCaseInsensitive = true
        };

        public string BaseUrl
        {
            get => _http.BaseAddress?.ToString() ?? "";
            set => _http.BaseAddress = new Uri(value.TrimEnd('/') + "/");
        }

        public string? JwtToken { get; private set; }
        public string? CurrentUserEmail { get; private set; }
        public string? CurrentUserRole { get; private set; }

        public TransixApiClient(string baseUrl = "http://localhost:5178")
        {
            _http = new HttpClient { BaseAddress = new Uri(baseUrl.TrimEnd('/') + "/") };
        }

        private async Task<T> SendAsync<T>(HttpMethod method, string endpoint, object? body = null)
        {
            var request = new HttpRequestMessage(method, endpoint);
            if (!string.IsNullOrEmpty(JwtToken))
                request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", JwtToken);

            if (body != null)
                request.Content = JsonContent.Create(body, options: _jsonOptions);

            var response = await _http.SendAsync(request);
            if (!response.IsSuccessStatusCode)
            {
                var errText = await response.Content.ReadAsStringAsync();
                throw new Exception(string.IsNullOrWhiteSpace(errText) ? $"HTTP {(int)response.StatusCode}" : errText.Trim('"'));
            }

            if (typeof(T) == typeof(string))
                return (T)(object)(await response.Content.ReadAsStringAsync());

            return (await response.Content.ReadFromJsonAsync<T>(_jsonOptions))!;
        }

        // 1. Auth
        public async Task<LoginResponse> LoginAsync(string email, string password)
        {
            var res = await SendAsync<LoginResponse>(HttpMethod.Post, "api/auth/login", new LoginRequest(email, password));
            JwtToken = res.Token;
            CurrentUserEmail = res.Email;
            CurrentUserRole = res.Role;
            return res;
        }

        public Task<string> SetUserRoleAsync(int userId, UserRole role)
            => SendAsync<string>(HttpMethod.Put, $"api/auth/set-role/{userId}", (int)role);

        // 2. Járatok & Események
        public Task<List<Trip>> GetTripsAsync() => SendAsync<List<Trip>>(HttpMethod.Get, "api/trips");
        public Task<Trip> CreateTripAsync(CreateTripRequest req) => SendAsync<Trip>(HttpMethod.Post, "api/trips", req);

        public Task<string> UpdateTripStatusAsync(int tripId, TripStatus status)
            => SendAsync<string>(HttpMethod.Put, $"api/tripevents/trips/{tripId}/status", (int)status);

        public Task<List<TripEvent>> GetTripEventsAsync(int tripId)
            => SendAsync<List<TripEvent>>(HttpMethod.Get, $"api/tripevents/trip/{tripId}");

        public Task<TripEvent> CreateTripEventAsync(CreateTripEventRequest req)
            => SendAsync<TripEvent>(HttpMethod.Post, "api/tripevents", req);

        public Task<List<SeatReservationInfo>> GetTripSeatsAsync(int tripId)
            => SendAsync<List<SeatReservationInfo>>(HttpMethod.Get, $"api/reservations/seats/{tripId}");

        // 3. Járművek
        public Task<List<Vehicle>> GetVehiclesAsync() => SendAsync<List<Vehicle>>(HttpMethod.Get, "api/vehicles");
        public Task<Vehicle> CreateVehicleAsync(CreateVehicleRequest req) => SendAsync<Vehicle>(HttpMethod.Post, "api/vehicles", req);
        public Task<string> GenerateSeatsAsync(int vehicleId)
            => SendAsync<string>(HttpMethod.Post, "api/reservations/generate-seats", new { vehicleId });

        // 4. Megállók & Útvonalak
        public Task<List<Stop>> GetStopsAsync() => SendAsync<List<Stop>>(HttpMethod.Get, "api/stops");
        public Task<Stop> CreateStopAsync(CreateStopRequest req) => SendAsync<Stop>(HttpMethod.Post, "api/stops", req);
        public Task<Route> CreateRouteAsync(CreateRouteRequest req) => SendAsync<Route>(HttpMethod.Post, "api/routes", req);
        public Task<List<RouteStop>> GetRouteStopsAsync() => SendAsync<List<RouteStop>>(HttpMethod.Get, "api/routes/stops");
        public Task<RouteStop> AddStopToRouteAsync(AddRouteStopRequest req)
            => SendAsync<RouteStop>(HttpMethod.Post, "api/routes/add-stop", req);

        // 5. Díjszabás & Bérletek
        public Task<List<FareRate>> GetFareRatesAsync() => SendAsync<List<FareRate>>(HttpMethod.Get, "api/farerates");
        public Task<FareRate> CreateFareRateAsync(CreateFareRateRequest req) => SendAsync<FareRate>(HttpMethod.Post, "api/farerates", req);

        public Task<List<PassType>> GetPassTypesAsync() => SendAsync<List<PassType>>(HttpMethod.Get, "api/passtypes");
        public Task<PassType> CreatePassTypeAsync(CreatePassTypeRequest req) => SendAsync<PassType>(HttpMethod.Post, "api/passtypes", req);
        public Task<string> DeactivatePassTypeAsync(int id) => SendAsync<string>(HttpMethod.Put, $"api/passtypes/{id}/deactivate");
    }
}