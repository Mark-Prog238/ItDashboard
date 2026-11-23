[CmdletBinding()]
param(
    [Parameter(Mandatory = $false)]
    [Alias("dry-run")]
    [switch]$DryRun,

    [Parameter(Mandatory = $false)]
    [string]$OutputDir = $(if ($env:BACKUP_OUTPUT_DIR) { $env:BACKUP_OUTPUT_DIR } else { ".\backups" }),

    [Parameter(Mandatory = $false)]
    [int]$RetentionDays = $(if ($env:BACKUP_RETENTION_DAYS -and ($env:BACKUP_RETENTION_DAYS -as [int]) -ge 1) { [int]$env:BACKUP_RETENTION_DAYS } else { 14 })
)

$ErrorActionPreference = "Stop"

if ($args -contains "--dry-run" -or $args -contains "-DryRun") {
    $DryRun = $true
}

if ($RetentionDays -lt 1) {
    $RetentionDays = 14
}
if ($RetentionDays -gt 3650) {
    $RetentionDays = 3650
}

$DbHost = if ($env:DATABASE_HOST) { $env:DATABASE_HOST } else { "127.0.0.1" }
$DbPort = if ($env:DATABASE_PORT) { $env:DATABASE_PORT } else { "5432" }
$DbUser = if ($env:DATABASE_USER) { $env:DATABASE_USER } else { "postgres" }
$DbName = if ($env:DATABASE_NAME) { $env:DATABASE_NAME } else { "it_dashboard" }

$Timestamp = (Get-Date).ToUniversalTime().ToString("yyyyMMddTHHmmssZ")
$ArchiveName = "butanplin-dashboard-$DbName-$Timestamp.dump"
$ArchivePath = Join-Path -Path $OutputDir -ChildPath $ArchiveName
$ChecksumPath = "$ArchivePath.sha256"

if ($DryRun) {
    Write-Output "[DRY-RUN] Butan Plin IT Dashboard PostgreSQL Backup Plan"
    Write-Output "[DRY-RUN] Target database : $DbUser@$DbHost`:$DbPort/$DbName"
    Write-Output "[DRY-RUN] Command         : pg_dump -h $DbHost -p $DbPort -U $DbUser -d $DbName --format=custom --compress=9 --no-owner --no-privileges -f `"$ArchivePath`""
    Write-Output "[DRY-RUN] Checksum        : Get-FileHash -Path `"$ArchivePath`" -Algorithm SHA256 -> `"$ChecksumPath`""
    Write-Output "[DRY-RUN] Retention policy: BACKUP_RETENTION_DAYS=$RetentionDays (prune *.dump and *.sha256 older than $RetentionDays days)"
    exit 0
}

$PgDumpCmd = Get-Command "pg_dump" -ErrorAction SilentlyContinue
if (-not $PgDumpCmd) {
    Write-Error "pg_dump was not found in PATH. Install PostgreSQL client tools or run with -DryRun."
    exit 1
}

if (-not (Test-Path -LiteralPath $OutputDir)) {
    New-Item -ItemType Directory -Path $OutputDir -Force | Out-Null
}

$PreviousPgPassword = $env:PGPASSWORD
try {
    $env:PGPASSWORD = $env:DATABASE_PASSWORD
    & $PgDumpCmd.Source `
        -h $DbHost `
        -p $DbPort `
        -U $DbUser `
        -d $DbName `
        --format=custom `
        --compress=9 `
        --no-owner `
        --no-privileges `
        -f $ArchivePath

    if ($LASTEXITCODE -ne 0) {
        throw "pg_dump exited with code $LASTEXITCODE"
    }
}
finally {
    $env:PGPASSWORD = $PreviousPgPassword
}

$HashResult = Get-FileHash -LiteralPath $ArchivePath -Algorithm SHA256
$HashLine = "$($HashResult.Hash.ToLowerInvariant())  $ArchiveName"
Set-Content -LiteralPath $ChecksumPath -Value $HashLine -Encoding UTF8

$CutoffDate = (Get-Date).ToUniversalTime().AddDays(-$RetentionDays)
Get-ChildItem -LiteralPath $OutputDir -File |
    Where-Object {
        ($_.Name -like "butanplin-dashboard-*.dump" -or $_.Name -like "butanplin-dashboard-*.dump.sha256") -and
        ($_.LastWriteTimeUtc -lt $CutoffDate)
    } |
    ForEach-Object {
        Remove-Item -LiteralPath $_.FullName -Force
    }

Write-Output "Backup completed: $ArchivePath"
Write-Output "SHA-256 checksum: $ChecksumPath"
exit 0
