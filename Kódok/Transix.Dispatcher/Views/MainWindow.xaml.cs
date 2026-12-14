using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using System.Threading.Tasks;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Threading;
using Transix.Dispatcher.Models;
using Transix.Dispatcher.Services;

namespace Transix.Dispatcher.Views
{
    public partial class MainWindow : Window
    {
        private readonly TransixApiClient _api;
        private readonly DispatcherTimer _timer;
        private List<Trip> _allTrips = new();
        private List<Vehicle> _allVehicles = new();

        public MainWindow(TransixApiClient api)
        {
            InitializeComponent();
            _api = api;
            TxtUserInfo.Text = $"{_api.CurrentUserEmail} ({_api.CurrentUserRole})";

            TxtNewTripDep.Text = DateTime.Now.AddHours(1).ToString("yyyy-MM-dd HH:mm");
            TxtNewTripArr.Text = DateTime.Now.AddHours(3).ToString("yyyy-MM-dd HH:mm");

            _timer = new DispatcherTimer { Interval = TimeSpan.FromSeconds(15) };
            _timer.Tick += async (_, _) =>
            {
                if (ChkAutoRefresh.IsChecked == true)
                    await LoadAllDataAsync();
            };
            _timer.Start();

            Loaded += async (_, _) => await LoadAllDataAsync();
        }

        private void SetStatus(string msg, bool isError = false)
        {
            TxtFooterStatus.Text = $"[{DateTime.Now:HH:mm:ss}] {msg}";
            TxtFooterStatus.Foreground = isError
                ? System.Windows.Media.Brushes.Salmon
                : System.Windows.Media.Brushes.LightGreen;
        }

        private async Task LoadAllDataAsync()
        {
            try
            {
                _allTrips = await _api.GetTripsAsync();
                _allVehicles = await _api.GetVehiclesAsync();
                var stops = await _api.GetStopsAsync();
                var fares = await _api.GetFareRatesAsync();
                var passes = await _api.GetPassTypesAsync();

                // KPI-k frissítése
                KpiTotalTrips.Text = _allTrips.Count.ToString();
                KpiInTransit.Text = _allTrips.Count(t => t.Status == TripStatus.InTransit).ToString();
                KpiDelayed.Text = _allTrips.Count(t => t.Status == TripStatus.Delayed || t.DelayMinutes > 0).ToString();
                KpiVehicles.Text = _allVehicles.Count(v => v.IsActive).ToString();

                ApplyTripFilter();

                GridVehicles.ItemsSource = _allVehicles;
                CmbNewTripVehicle.ItemsSource = _allVehicles.Where(v => v.IsActive).ToList();
                if (CmbNewTripVehicle.Items.Count > 0 && CmbNewTripVehicle.SelectedIndex < 0)
                    CmbNewTripVehicle.SelectedIndex = 0;

                GridStops.ItemsSource = stops;
                CmbRsStop.ItemsSource = stops;
                if (CmbRsStop.Items.Count > 0 && CmbRsStop.SelectedIndex < 0)
                    CmbRsStop.SelectedIndex = 0;

                GridFares.ItemsSource = fares;
                GridPasses.ItemsSource = passes;

                SetStatus("Adatok sikeresen szinkronizálva a backenddel.");
            }
            catch (Exception ex)
            {
                SetStatus($"Szinkronizációs hiba: {ex.Message}", true);
            }
        }

        private void ApplyTripFilter()
        {
            if (CmbTripFilter.SelectedItem is ComboBoxItem item && int.TryParse(item.Tag?.ToString(), out int tag))
            {
                GridTrips.ItemsSource = tag == -1
                    ? _allTrips
                    : _allTrips.Where(t => (int)t.Status == tag).ToList();
            }
        }

        private void CmbTripFilter_SelectionChanged(object sender, SelectionChangedEventArgs e) => ApplyTripFilter();
        private async void BtnRefreshAll_Click(object sender, RoutedEventArgs e) => await LoadAllDataAsync();

        private async void GridTrips_SelectionChanged(object sender, SelectionChangedEventArgs e)
        {
            if (GridTrips.SelectedItem is not Trip trip) return;

            TxtSelectedTripInfo.Text = $"Járat #{trip.Id} | Útvonal #{trip.RouteId} | Jármű #{trip.VehicleId}";
            try
            {
                // Események betöltése
                var events = await _api.GetTripEventsAsync(trip.Id);
                ListTripEvents.ItemsSource = events.Select(ev =>
                    $"[{ev.CreatedAt:HH:mm}] {ev.EventType} (+{ev.DelayMinutesAdded}p): {ev.Description}");

                // Telítettség becslés lekérdezése
                var seats = await _api.GetTripSeatsAsync(trip.Id);
                var vehicle = _allVehicles.FirstOrDefault(v => v.Id == trip.VehicleId);
                int totalCap = vehicle?.Capacity ?? seats.Count;
                int reserved = seats.Count(s => s.IsReserved);
                double pct = totalCap > 0 ? (double)reserved / totalCap * 100 : 0;
                TxtOccupancyInfo.Text = $"Telítettség: {reserved} / {totalCap} fő ({pct:F0}%)";
            }
            catch (Exception ex)
            {
                TxtOccupancyInfo.Text = $"Telítettség/esemény hiba: {ex.Message}";
            }
        }

        private async void BtnUpdateTripStatus_Click(object sender, RoutedEventArgs e)
        {
            if (GridTrips.SelectedItem is not Trip trip) return;
            if (CmbNewTripStatus.SelectedItem is ComboBoxItem item && int.TryParse(item.Tag?.ToString(), out int statusVal))
            {
                try
                {
                    await _api.UpdateTripStatusAsync(trip.Id, (TripStatus)statusVal);
                    SetStatus($"Járat #{trip.Id} státusza frissítve.");
                    await LoadAllDataAsync();
                }
                catch (Exception ex) { SetStatus(ex.Message, true); }
            }
        }

        private async void BtnCreateTripEvent_Click(object sender, RoutedEventArgs e)
        {
            if (GridTrips.SelectedItem is not Trip trip) return;
            try
            {
                int evType = int.Parse(((ComboBoxItem)CmbEventType.SelectedItem).Tag.ToString()!);
                int delay = int.Parse(TxtEventDelay.Text);
                await _api.CreateTripEventAsync(new CreateTripEventRequest(
                    trip.Id, trip.DriverId, (EventType)evType, delay, TxtEventDesc.Text));

                SetStatus($"Rendkívüli esemény rögzítve a #{trip.Id} járathoz (utasok értesítve).");
                await LoadAllDataAsync();
            }
            catch (Exception ex) { SetStatus(ex.Message, true); }
        }

        private async void BtnCreateTrip_Click(object sender, RoutedEventArgs e)
        {
            try
            {
                if (CmbNewTripVehicle.SelectedItem is not Vehicle veh)
                    throw new Exception("Válasszon ki egy aktív járművet!");

                var req = new CreateTripRequest(
                    int.Parse(TxtNewTripRouteId.Text),
                    veh.Id,
                    int.Parse(TxtNewTripDriverId.Text),
                    DateTime.Parse(TxtNewTripDep.Text),
                    DateTime.Parse(TxtNewTripArr.Text));

                await _api.CreateTripAsync(req);
                SetStatus("Új járat sikeresen létrehozva.");
                await LoadAllDataAsync();
            }
            catch (Exception ex) { SetStatus(ex.Message, true); }
        }

        private async void BtnCreateVehicle_Click(object sender, RoutedEventArgs e)
        {
            try
            {
                await _api.CreateVehicleAsync(new CreateVehicleRequest(
                    TxtVehPlate.Text, TxtVehModel.Text, int.Parse(TxtVehCap.Text)));
                SetStatus("Új jármű felvéve.");
                await LoadAllDataAsync();
            }
            catch (Exception ex) { SetStatus(ex.Message, true); }
        }

        private async void BtnGenerateSeats_Click(object sender, RoutedEventArgs e)
        {
            if (GridVehicles.SelectedItem is not Vehicle veh)
            {
                SetStatus("Előbb jelöljön ki egy járművet a táblázatban!", true);
                return;
            }
            try
            {
                await _api.GenerateSeatsAsync(veh.Id);
                SetStatus($"{veh.LicensePlate} járműhöz az ülőhelyek legenerálva.");
            }
            catch (Exception ex) { SetStatus(ex.Message, true); }
        }

        private async void BtnCreateStop_Click(object sender, RoutedEventArgs e)
        {
            try
            {
                await _api.CreateStopAsync(new CreateStopRequest(
                    TxtStopName.Text,
                    TxtStopCity.Text,
                    double.Parse(TxtStopLat.Text, CultureInfo.InvariantCulture),
                    double.Parse(TxtStopLon.Text, CultureInfo.InvariantCulture)));
                SetStatus("Új megálló rögzítve.");
                await LoadAllDataAsync();
            }
            catch (Exception ex) { SetStatus(ex.Message, true); }
        }

        private async void BtnCreateRoute_Click(object sender, RoutedEventArgs e)
        {
            try
            {
                var route = await _api.CreateRouteAsync(new CreateRouteRequest(TxtRouteNum.Text, TxtRouteName.Text));
                SetStatus($"Útvonal létrehozva (ID: {route.Id}).");
            }
            catch (Exception ex) { SetStatus(ex.Message, true); }
        }

        private async void BtnAddRouteStop_Click(object sender, RoutedEventArgs e)
        {
            try
            {
                if (CmbRsStop.SelectedItem is not Stop stop)
                    throw new Exception("Válasszon megállót!");

                await _api.AddStopToRouteAsync(new AddRouteStopRequest(
                    int.Parse(TxtRsRouteId.Text),
                    stop.Id,
                    int.Parse(TxtRsOrder.Text),
                    double.Parse(TxtRsDist.Text, CultureInfo.InvariantCulture),
                    int.Parse(TxtRsTime.Text)));
                SetStatus("Megálló hozzárendelve az útvonalhoz.");
            }
            catch (Exception ex) { SetStatus(ex.Message, true); }
        }

        private async void BtnCreateFare_Click(object sender, RoutedEventArgs e)
        {
            try
            {
                await _api.CreateFareRateAsync(new CreateFareRateRequest(
                    double.Parse(TxtFareMin.Text, CultureInfo.InvariantCulture),
                    double.Parse(TxtFareMax.Text, CultureInfo.InvariantCulture),
                    decimal.Parse(TxtFarePrice.Text, CultureInfo.InvariantCulture)));
                SetStatus("Viteldíjsáv rögzítve.");
                await LoadAllDataAsync();
            }
            catch (Exception ex) { SetStatus(ex.Message, true); }
        }

        private async void BtnCreatePass_Click(object sender, RoutedEventArgs e)
        {
            try
            {
                int disc = int.Parse(((ComboBoxItem)CmbPassDiscount.SelectedItem).Tag.ToString()!);
                await _api.CreatePassTypeAsync(new CreatePassTypeRequest(
                    TxtPassName.Text, int.Parse(TxtPassDays.Text), decimal.Parse(TxtPassPrice.Text), (DiscountCategory)disc));
                SetStatus("Új bérlettípus létrehozva.");
                await LoadAllDataAsync();
            }
            catch (Exception ex) { SetStatus(ex.Message, true); }
        }

        private async void BtnDeactivatePass_Click(object sender, RoutedEventArgs e)
        {
            if (GridPasses.SelectedItem is not PassType pass) return;
            try
            {
                await _api.DeactivatePassTypeAsync(pass.Id);
                SetStatus($"'{pass.Name}' bérlettípus deaktiválva.");
                await LoadAllDataAsync();
            }
            catch (Exception ex) { SetStatus(ex.Message, true); }
        }

        private async void BtnSetRole_Click(object sender, RoutedEventArgs e)
        {
            try
            {
                int role = int.Parse(((ComboBoxItem)CmbNewRole.SelectedItem).Tag.ToString()!);
                await _api.SetUserRoleAsync(int.Parse(TxtRoleUserId.Text), (UserRole)role);
                SetStatus("Felhasználói szerepkör módosítva.");
            }
            catch (Exception ex) { SetStatus(ex.Message, true); }
        }
    }
}