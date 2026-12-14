using System;
using System.Windows;
using Transix.Dispatcher.Services;

namespace Transix.Dispatcher.Views
{
    public partial class LoginWindow : Window
    {
        public LoginWindow() => InitializeComponent();

        private async void BtnLogin_Click(object sender, RoutedEventArgs e)
        {
            TxtStatus.Text = "Kapcsolódás...";
            try
            {
                var api = new TransixApiClient(TxtApiUrl.Text);
                var loginRes = await api.LoginAsync(TxtEmail.Text, TxtPassword.Password);

                if (loginRes.Role != "dispatcher" && loginRes.Role != "admin")
                {
                    TxtStatus.Text = $"Nincs diszpécseri jogosultság! (Szerepkör: {loginRes.Role})";
                    return;
                }

                var mainWin = new MainWindow(api);
                mainWin.Show();
                Close();
            }
            catch (Exception ex)
            {
                TxtStatus.Text = $"Hiba: {ex.Message}";
            }
        }
    }
}