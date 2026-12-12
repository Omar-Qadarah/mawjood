@echo off
setlocal
set "APACHE=C:\xampp\apache\bin\httpd.exe"
set "PHP=C:\xampp\php\php.exe"
if not exist "%APACHE%" (
    echo XAMPP Apache was not found in C:\xampp.
    exit /b 1
)
if not exist "%~dp0..\vendor\autoload.php" (
    echo Install the Laravel dependencies in backend first.
    exit /b 1
)
if not exist "%~dp0..\public\build\manifest.json" (
    echo Build the Mawjood frontend first.
    exit /b 1
)
"%PHP%" -r "exit(@fsockopen('127.0.0.1', 8012) ? 1 : 0);"
if errorlevel 1 (
    echo Port 8012 is in use. Check http://127.0.0.1:8012/
    exit /b 1
)
for %%I in ("%~dp0..\public") do set "MAWJOOD_PUBLIC=%%~fI"
set "MAWJOOD_RUN=%TEMP%\Mawjood-Project-8012"
if not exist "%MAWJOOD_RUN%" mkdir "%MAWJOOD_RUN%" || exit /b 1
set "MAWJOOD_PUBLIC=%MAWJOOD_PUBLIC:\=/%"
set "MAWJOOD_RUN=%MAWJOOD_RUN:\=/%"
set "PHP_INI_SCAN_DIR=%~dp0php"
set "APP_URL=http://127.0.0.1:8012"
set "APP_DEBUG=false"
set "SANCTUM_STATEFUL_DOMAINS=127.0.0.1:8012"
set "SESSION_COOKIE=mawjood_local_8012"
rem Use a dedicated Laravel configuration for threaded Apache, refreshed on each start.
set "APP_CONFIG_CACHE=bootstrap/cache/config.mawjood-8012.php"
"%PHP%" "%~dp0..\artisan" config:cache || exit /b 1
echo Start MySQL in XAMPP. Open %APP_URL%/  ^(Ctrl+C stops this server.^)
"%APACHE%" -f "%~dp0httpd.conf"
if errorlevel 1 (
    echo Check "%MAWJOOD_RUN%/apache-error.log" and whether port 8012 is in use.
    exit /b 1
)
