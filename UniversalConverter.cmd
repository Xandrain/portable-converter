@echo off
rem Starts Universal Converter from the repository (development copy), without a
rem terminal window: uses the .venv next to this file (python -m venv .venv, then
rem .venv\Scripts\pip install -e ".[dev]"). The portable build has its own
rem UniversalConverter.exe instead.
setlocal
set "ROOT=%~dp0"
set "PYW=%ROOT%.venv\Scripts\pythonw.exe"
if not exist "%PYW%" (
    echo The .venv folder was not found next to this file.
    echo Create it with:  python -m venv .venv  then  .venv\Scripts\pip install -e ".[dev]"
    pause
    exit /b 1
)
set "PYTHONPATH=%ROOT%src;%PYTHONPATH%"
start "" "%PYW%" -m universal_converter %*
