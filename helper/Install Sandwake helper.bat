@echo off
rem Installs the Sandwake helper for this Windows user only. No administrator rights needed.
rem It puts Python libraries and one script in %LOCALAPPDATA%\Sandwake helper and starts it at sign-in.
rem To remove it, run this file again with the word remove after it, or see the end of this file.
setlocal
title Sandwake helper
set "DIR=%LOCALAPPDATA%\Sandwake helper"
set "LINK=%APPDATA%\Microsoft\Windows\Start Menu\Programs\Startup\Sandwake helper.lnk"
set "FROM=https://caird89.github.io/sandwake/helper/sandwake_helper.py"
if /i "%~1"=="remove" goto remove

echo.
echo  Installing the Sandwake helper. This takes a minute or two.
echo.
set "PY="
for %%V in (3.13 3.12 3.14 3.11) do if not defined PY py -%%V -c "import sys" >nul 2>&1 && set "PY=py -%%V"
if defined PY goto havepython
python -c "import sys; sys.exit(0 if sys.version_info >= (3, 11) else 1)" >nul 2>&1 && set "PY=python"
if defined PY goto havepython
echo  Python is needed and is not here yet. Getting it from Microsoft's installer...
winget install --exact --id Python.Python.3.13 --scope user --silent --accept-package-agreements --accept-source-agreements
set "PY="%LOCALAPPDATA%\Programs\Python\Python313\python.exe""
%PY% -c "import sys" >nul 2>&1
if errorlevel 1 goto nopython

:havepython
echo  Using %PY%
call :stop
if not exist "%DIR%" mkdir "%DIR%"
curl.exe -fsSL -o "%DIR%\sandwake_helper.py" "%FROM%"
if errorlevel 1 goto nofile
%PY% -m venv "%DIR%\env"
if errorlevel 1 goto failed
"%DIR%\env\Scripts\python.exe" -m pip install --quiet --disable-pip-version-check "bleak==3.1.0" "websockets==15.0.1"
if errorlevel 1 goto failed
"%DIR%\env\Scripts\python.exe" -c "import bleak, websockets"
if errorlevel 1 goto failed
powershell -NoProfile -Command "$s=(New-Object -ComObject WScript.Shell).CreateShortcut($env:LINK); $s.TargetPath=$env:DIR+'\env\Scripts\pythonw.exe'; $s.Arguments='\"'+$env:DIR+'\sandwake_helper.py\"'; $s.WorkingDirectory=$env:DIR; $s.Save()"
if not exist "%LINK%" goto failed
start "" "%LINK%"
ping -n 5 127.0.0.1 >nul
powershell -NoProfile -Command "$c=New-Object Net.Sockets.TcpClient; try { $c.Connect('127.0.0.1',47811); exit 0 } catch { exit 1 }"
if errorlevel 1 goto notrunning
echo.
echo  Done. The helper is running and will start by itself when you sign in.
echo  Now open Sandwake, go to Settings, Connect by itself, and turn it on.
echo.
pause
exit /b 0

:stop
powershell -NoProfile -Command "Get-CimInstance Win32_Process | Where-Object { $_.Name -like 'python*' -and $_.CommandLine -like '*sandwake_helper.py*' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force }" >nul 2>&1
exit /b 0

:remove
call :stop
if exist "%LINK%" del "%LINK%"
if exist "%DIR%" rmdir /s /q "%DIR%"
echo  The Sandwake helper is removed.
pause
exit /b 0

:nopython
echo.
echo  Python could not be installed. Get it from python.org, then run this again.
pause
exit /b 1
:nofile
echo.
echo  The helper script did not download. Check the internet, then run this again.
pause
exit /b 1
:notrunning
echo.
echo  It is installed but did not start. Details are in "%DIR%\helper.log".
pause
exit /b 1
:failed
echo.
echo  Something went wrong above. Nothing else on this computer was changed.
pause
exit /b 1
