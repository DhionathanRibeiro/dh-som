@echo off
rem Compila o ajudante de áudio com o compilador C# que já vem no Windows (.NET Framework)
set F=C:\Windows\Microsoft.NET\Framework64\v4.0.30319
set W=C:\Windows\System32\WinMetadata
"%F%\csc.exe" /nologo /optimize+ /platform:x64 /target:exe /out:"%~dp0dh-som-audio.exe" /r:"%W%\Windows.Foundation.winmd" /r:"%W%\Windows.Media.winmd" /r:"%W%\Windows.Storage.winmd" /r:"%F%\System.Runtime.dll" "%~dp0audio.cs" "%~dp0media.cs"
