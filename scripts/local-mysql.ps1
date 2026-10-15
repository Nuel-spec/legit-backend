param([ValidateSet('start', 'stop', 'status')][string]$Action = 'status')
$ErrorActionPreference = 'Stop'
$repositoryPath = Split-Path -Parent $PSScriptRoot
$toolingPath = Join-Path $repositoryPath '.local'
$mysqlBinary = Join-Path $toolingPath 'mysql-8.4.8-winx64/bin/mysqld.exe'
$configurationPath = Join-Path $toolingPath 'mysql.ini'
$pidPath = Join-Path $toolingPath 'mysql.pid'
if (!(Test-Path -LiteralPath $mysqlBinary) -or !(Test-Path -LiteralPath $configurationPath)) {
    throw 'Local MySQL tooling is not installed. See docs/local-mysql.md.'
}
if ($Action -eq 'start') {
    if (Test-Path -LiteralPath $pidPath) {
        $mysqlProcessId = [int](Get-Content -LiteralPath $pidPath)
        if (Get-Process -Id $mysqlProcessId -ErrorAction SilentlyContinue) { Write-Output 'Local MySQL is already running.'; exit 0 }
    }
    Start-Process -FilePath $mysqlBinary -ArgumentList "--defaults-file=$configurationPath" -WindowStyle Hidden
    Write-Output 'Local MySQL start requested on 127.0.0.1:3307.'
} elseif ($Action -eq 'stop') {
    # mysqladmin reads the ignored local credential file; never put a password on the command line.
    $adminConfiguration = Join-Path $toolingPath 'mysql-admin.cnf'
    & (Join-Path $toolingPath 'mysql-8.4.8-winx64/bin/mysqladmin.exe') "--defaults-extra-file=$adminConfiguration" shutdown
    if ($LASTEXITCODE -ne 0) { throw 'Local MySQL shutdown failed.' }
} else {
    $connection = [Net.Sockets.TcpClient]::new()
    try { $connection.Connect('127.0.0.1', 3307); Write-Output 'Local MySQL port 3307 is accepting connections.' }
    finally { $connection.Dispose() }
}
