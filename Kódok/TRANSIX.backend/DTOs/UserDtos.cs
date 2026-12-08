using System.ComponentModel.DataAnnotations;
using Transix.Api.Models;

namespace Transix.Api.DTOs
{
    public class UpdateUserDto
    {
        [EmailAddress(ErrorMessage = "Érvénytelen e-mail formátum.")]
        [MaxLength(191)]
        public string? Email { get; set; }

        [MaxLength(100)]
        public string? FirstName { get; set; }

        [MaxLength(100)]
        public string? LastName { get; set; }

        [MaxLength(30)]
        public string? Phone { get; set; }

        // Opcionális jelszócsere
        [MinLength(6, ErrorMessage = "A jelszónak legalább 6 karakternek kell lennie.")]
        public string? NewPassword { get; set; }

        // Csak Admin szerepkörrel módosítható mezők
        public UserRole? Role { get; set; }
        public DiscountCategory? DiscountCategory { get; set; }
    }
}