$ErrorActionPreference = 'Stop'
if (!(Test-Path ".\server\scripts\check-real-mail.cjs")) {
  throw 'Once INSTALL_REAL_MAIL.cjs dosyasini proje kokunde calistirin.'
}
# Do not save or print the app password. Only this process and its child receive it.
$names = @("NODE_ENV","NOVA_MAIL_MODE","NOVA_SMTP_USER","NOVA_SMTP_PASS","NOVA_MAIL_ALLOWED_TO")
$old = @{}
foreach ($name in $names) { $old[$name] = [Environment]::GetEnvironmentVariable($name, "Process") }
if ($env:NODE_ENV -eq "production") { throw 'Bu yerel teslim modu production ortaminda calismaz.' }
$sender = (Read-Host "Gmail gonderici adresiniz").Trim()
$recipient = (Read-Host "Kendi test alici adresiniz (bos = gonderici)").Trim()
if (!$recipient) { $recipient = $sender }
$secure = Read-Host "Google uygulama sifresi (normal Gmail sifresi degil)" -AsSecureString
$ptr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
try {
  $env:NODE_ENV = "development"
  $env:NOVA_MAIL_MODE = "smtp"
  $env:NOVA_SMTP_USER = $sender
  $env:NOVA_SMTP_PASS = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptr)
  $env:NOVA_MAIL_ALLOWED_TO = $recipient
  & node ".\server\scripts\check-real-mail.cjs"
  if ($LASTEXITCODE -ne 0) { throw 'Gonderim testi basarisiz. Backend baslatilmadi.' }
  & node ".\server\index.js"
} finally {
  [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptr)
  if ($secure) { $secure.Dispose() }
  foreach ($name in $names) { [Environment]::SetEnvironmentVariable($name, $old[$name], "Process") }
}
