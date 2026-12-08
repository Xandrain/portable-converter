/*
 * UniversalConverter.exe: the only program at the root of the portable folder.
 *
 * It starts app\UniversalConverterApp.exe (the Nuitka build, with its Python runtime
 * and Qt DLLs) with the same arguments, waits for it and returns its exit code, so
 * "UniversalConverter.exe --self-test" works from a script. No console window.
 *
 * Built by tools/build.py with MinGW-w64 (gcc) or MSVC (cl):
 *   gcc -O2 -s -municode -mwindows launcher.c -o UniversalConverter.exe
 *   cl /O2 launcher.c /link /SUBSYSTEM:WINDOWS user32.lib
 */

#define WIN32_LEAN_AND_MEAN
#include <windows.h>
#include <wchar.h>

#define APP_EXE L"app\\UniversalConverterApp.exe"

/* Skip argv[0] in the raw command line (quoted or not), keeping the rest as is. */
static const wchar_t *arguments(const wchar_t *cmd) {
    if (*cmd == L'"') {
        cmd++;
        while (*cmd && *cmd != L'"') cmd++;
        if (*cmd) cmd++;
    } else {
        while (*cmd && *cmd != L' ' && *cmd != L'\t') cmd++;
    }
    while (*cmd == L' ' || *cmd == L'\t') cmd++;
    return cmd;
}

int WINAPI wWinMain(HINSTANCE inst, HINSTANCE prev, PWSTR cmdline, int show) {
    (void)inst; (void)prev; (void)cmdline; (void)show;
    static wchar_t dir[32768], exe[32768], line[65536];

    DWORD n = GetModuleFileNameW(NULL, dir, 32768);
    if (n == 0 || n >= 32768) return 1;
    wchar_t *slash = wcsrchr(dir, L'\\');
    if (slash) slash[1] = L'\0';

    swprintf(exe, 32768, L"%ls%ls", dir, APP_EXE);
    if (GetFileAttributesW(exe) == INVALID_FILE_ATTRIBUTES) {
        wchar_t msg[33000];
        swprintf(msg, 33000,
                 L"Cannot find %ls\n\nKeep UniversalConverter.exe next to its \"app\" "
                 L"folder (copy or unzip the whole UniversalConverter folder).", exe);
        MessageBoxW(NULL, msg, L"Universal Converter", MB_ICONERROR | MB_OK);
        return 2;
    }

    swprintf(line, 65536, L"\"%ls\" %ls", exe, arguments(GetCommandLineW()));

    STARTUPINFOW si;
    PROCESS_INFORMATION pi;
    ZeroMemory(&si, sizeof si);
    si.cb = sizeof si;
    ZeroMemory(&pi, sizeof pi);
    if (!CreateProcessW(exe, line, NULL, NULL, FALSE, 0, NULL, dir, &si, &pi)) {
        wchar_t msg[33000];
        swprintf(msg, 33000, L"Cannot start %ls (error %lu).", exe, GetLastError());
        MessageBoxW(NULL, msg, L"Universal Converter", MB_ICONERROR | MB_OK);
        return 3;
    }
    /* Let the app bring its window to the foreground. */
    AllowSetForegroundWindow(pi.dwProcessId);
    WaitForSingleObject(pi.hProcess, INFINITE);
    DWORD code = 1;
    GetExitCodeProcess(pi.hProcess, &code);
    CloseHandle(pi.hThread);
    CloseHandle(pi.hProcess);
    return (int)code;
}
