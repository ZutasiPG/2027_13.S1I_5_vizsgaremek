using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace Transix.Api.Models
{
    public enum AuditOperationType
    {
        INSERT,
        UPDATE,
        DELETE
    }

    [Table("auditLog")]
    public class AuditLog
    {
        [Key]
        [Column("auditId")]
        public ulong AuditId { get; set; }

        [Required]
        [MaxLength(64)]
        [Column("tableName")]
        public string TableName { get; set; } = string.Empty;

        [Required]
        [MaxLength(255)]
        [Column("recordKey")]
        public string RecordKey { get; set; } = string.Empty;

        [Required]
        [Column("operationType")]
        public AuditOperationType OperationType { get; set; }

        [Column("oldData", TypeName = "json")]
        public string? OldData { get; set; }

        [Column("newData", TypeName = "json")]
        public string? NewData { get; set; }

        [Column("changedBy")]
        public ulong? ChangedBy { get; set; }

        [Column("changedAt")]
        public DateTime ChangedAt { get; set; } = DateTime.Now;
    }
}