# PowerShell script to get Supabase credentials
# Run this after starting Supabase with: supabase start

Write-Host "`n=== Supabase Local Credentials ===" -ForegroundColor Cyan
Write-Host ""

# Try to get status from Supabase CLI
try {
    $status = supabase status 2>&1
    if ($LASTEXITCODE -eq 0) {
        Write-Host $status
        Write-Host "`n✅ Copy the 'API URL' and 'anon key' values above" -ForegroundColor Green
    } else {
        Write-Host "❌ Supabase CLI not found or Supabase not running" -ForegroundColor Red
        Write-Host "`nPlease:" -ForegroundColor Yellow
        Write-Host "1. Install Supabase CLI: npm install -g supabase" -ForegroundColor White
        Write-Host "2. Start Supabase: supabase start" -ForegroundColor White
        Write-Host "3. Then run this script again" -ForegroundColor White
    }
} catch {
    Write-Host "❌ Error: $_" -ForegroundColor Red
    Write-Host "`nAlternative: Open http://127.0.0.1:54323 in your browser" -ForegroundColor Yellow
    Write-Host "Then go to: Settings → API" -ForegroundColor Yellow
}

Write-Host "`n=== Default Local Values (if Supabase is running) ===" -ForegroundColor Cyan
Write-Host "API URL: http://127.0.0.1:54321" -ForegroundColor White
Write-Host "Studio URL: http://127.0.0.1:54323" -ForegroundColor White
Write-Host "`nNote: The anon key is unique to your local instance." -ForegroundColor Gray
Write-Host "You must get it from 'supabase status' or Supabase Studio.`n" -ForegroundColor Gray

