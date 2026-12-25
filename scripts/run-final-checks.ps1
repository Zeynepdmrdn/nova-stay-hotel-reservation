$ErrorActionPreference = 'Stop'
if (!(Test-Path ".\server\index.js") -or !(Test-Path ".\tests\general-25.cjs")) {
    throw "Projenin ana klasorunde calistirin."
}
function Check-Exit([string]$name) {
    if ($LASTEXITCODE -ne 0) { throw "$name basarisiz. Terminal ciktilarini kontrol edin." }
}
& npm.cmd --prefix client run build
Check-Exit "Frontend build"
& node ".\tests\general-25.cjs"
Check-Exit "Genel kontroller"
& node ".\tests\security-20.cjs"
Check-Exit "Guvenlik kontrolleri"
& node ".\tests\final-security-audit.cjs"
Check-Exit "Son denetim"
& node ".\tests\api-smoke.cjs"
Check-Exit "API"
& node --test ".\tests\mailDelivery.test.cjs"
Check-Exit "SMTP"
Write-Host "BASARILI: 77 otomatik kontrol ve frontend build tamamlandi." -ForegroundColor Green
