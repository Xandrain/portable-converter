/*
 * UniversalConverter.exe: the only program at the root of the portable folder.
 *
 * It starts app\UniversalConverterApp.exe (the Nuitka build, with its Python runtime
 * and Qt DLLs) with the same arguments, waits for it and returns its exit code, so
 * "UniversalConverter.exe --self-test" works from a script. No console window.
 *
 * It also applies app updates, which the app cannot do itself because its files are
 * in use while it runs (see src/universal_converter/updates.py):
 *
 *   data\update\staged\READY.json   an update downloaded and verified by the app
 *   data\update\staged\app\         the new app\ folder
 *   data\update\staged\UniversalConverter.exe   the new launcher (optional)
 *
 * Before starting the app (and when the app exits with code 75, "restart to
 * update"), the launcher moves app\ (and itself) to data\update\previous\, moves the
 * staged files in, and writes data\update\PENDING. The new app deletes PENDING and
 * previous\ once it has started. If the app exits or cannot start while PENDING is
 * still there, the launcher puts the previous version back, writes
 * data\update\ROLLED_BACK (the app reports it) and starts the previous version.
 *
 * Built by tools/build.py with MinGW-w64 (gcc) or MSVC (cl):
 *   gcc -O2 -s -municode -mwindows launcher.c -o UniversalConverter.exe
 *   cl /O2 launcher.c /link /SUBSYSTEM:WINDOWS user32.lib
 */

#define WIN32_LEAN_AND_MEAN
#include <windows.h>
#include <wchar.h>

#define APP_EXE L"app\\UniversalConverterApp.exe"
#define RESTART_CODE 75
#define P 32768

static wchar_t root[P], self[P], upd[P];
static int quiet; /* UC_LAUNCHER_QUIET=1: no message boxes (CI tests) */

static void message(const wchar_t *text, UINT icon) {
    if (!quiet) MessageBoxW(NULL, text, L"Universal Converter", icon | MB_OK);
}

static int exists(const wchar_t *path) {
    return GetFileAttributesW(path) != INVALID_FILE_ATTRIBUTES;
}

static int move(const wchar_t *from, const wchar_t *to) {
    return MoveFileExW(from, to, MOVEFILE_WRITE_THROUGH) != 0;
}

static void touch(const wchar_t *path) {
    HANDLE h = CreateFileW(path, GENERIC_WRITE, 0, NULL, CREATE_ALWAYS,
                           FILE_ATTRIBUTE_NORMAL, NULL);
    if (h != INVALID_HANDLE_VALUE) CloseHandle(h);
}

/* Delete a file or a folder and everything in it (best effort). */
static void rmtree(const wchar_t *path) {
    DWORD attr = GetFileAttributesW(path);
    if (attr == INVALID_FILE_ATTRIBUTES) return;
    if (attr & FILE_ATTRIBUTE_READONLY)
        SetFileAttributesW(path, attr & ~FILE_ATTRIBUTE_READONLY);
    if (!(attr & FILE_ATTRIBUTE_DIRECTORY) || (attr & FILE_ATTRIBUTE_REPARSE_POINT)) {
        if (attr & FILE_ATTRIBUTE_DIRECTORY) RemoveDirectoryW(path);
        else DeleteFileW(path);
        return;
    }
    wchar_t *pattern = (wchar_t *)HeapAlloc(GetProcessHeap(), 0, P * sizeof(wchar_t));
    wchar_t *child = (wchar_t *)HeapAlloc(GetProcessHeap(), 0, P * sizeof(wchar_t));
    if (pattern && child) {
        swprintf(pattern, P, L"%ls\\*", path);
        WIN32_FIND_DATAW fd;
        HANDLE h = FindFirstFileW(pattern, &fd);
        if (h != INVALID_HANDLE_VALUE) {
            do {
                if (!wcscmp(fd.cFileName, L".") || !wcscmp(fd.cFileName, L"..")) continue;
                swprintf(child, P, L"%ls\\%ls", path, fd.cFileName);
                rmtree(child);
            } while (FindNextFileW(h, &fd));
            FindClose(h);
        }
    }
    if (pattern) HeapFree(GetProcessHeap(), 0, pattern);
    if (child) HeapFree(GetProcessHeap(), 0, child);
    RemoveDirectoryW(path);
}

/* Apply a staged update. Returns 1 if the app was replaced. */
static int apply_update(void) {
    static wchar_t ready[P], staged[P], prev[P], app[P], app_new[P], app_prev[P];
    static wchar_t exe_new[P], exe_prev[P], pending[P];
    swprintf(staged, P, L"%lsstaged", upd);
    swprintf(ready, P, L"%ls\\READY.json", staged);
    if (!exists(ready)) return 0;

    swprintf(prev, P, L"%lsprevious", upd);
    swprintf(app, P, L"%lsapp", root);
    swprintf(app_new, P, L"%ls\\app", staged);
    swprintf(app_prev, P, L"%ls\\app", prev);
    swprintf(exe_new, P, L"%ls\\UniversalConverter.exe", staged);
    swprintf(exe_prev, P, L"%ls\\UniversalConverter.exe", prev);
    swprintf(pending, P, L"%lsPENDING", upd);
    if (!exists(app_new)) {
        rmtree(staged);
        return 0;
    }

    rmtree(prev);
    CreateDirectoryW(prev, NULL);
    if (!move(app, app_prev)) return 0; /* app\ in use (another instance): retry later */
    if (!move(app_new, app)) {
        move(app_prev, app);
        return 0;
    }
    if (exists(exe_new) && move(self, exe_prev)) {
        /* Windows lets a running program be renamed, so the launcher replaces itself. */
        if (!move(exe_new, self)) move(exe_prev, self);
    }
    touch(pending);
    rmtree(staged);
    return 1;
}

/* The updated app did not confirm that it started: restore the previous version. */
static void rollback(void) {
    static wchar_t pending[P], prev[P], failed[P], app[P], app_prev[P], app_failed[P];
    static wchar_t exe_prev[P], exe_failed[P], marker[P];
    swprintf(pending, P, L"%lsPENDING", upd);
    swprintf(prev, P, L"%lsprevious", upd);
    swprintf(failed, P, L"%lsfailed", upd);
    swprintf(app, P, L"%lsapp", root);
    swprintf(app_prev, P, L"%ls\\app", prev);
    swprintf(app_failed, P, L"%ls\\app", failed);
    swprintf(exe_prev, P, L"%ls\\UniversalConverter.exe", prev);
    swprintf(exe_failed, P, L"%ls\\UniversalConverter.exe", failed);
    swprintf(marker, P, L"%lsROLLED_BACK", upd);

    DeleteFileW(pending);
    if (!exists(app_prev)) return;
    rmtree(failed);
    CreateDirectoryW(failed, NULL);
    if (!move(app, app_failed)) rmtree(app);
    if (!move(app_prev, app)) return;
    if (exists(exe_prev) && move(self, exe_failed)) {
        if (!move(exe_prev, self)) move(exe_failed, self);
    }
    touch(marker);
    message(L"The update of Universal Converter did not start correctly.\n\n"
            L"The previous version was restored.", MB_ICONWARNING);
}

static int pending_update(void) {
    static wchar_t pending[P];
    swprintf(pending, P, L"%lsPENDING", upd);
    return exists(pending);
}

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
    static wchar_t exe[P], line[2 * P];

    /* No system popups (e.g. for a damaged app\ exe): report errors ourselves. */
    SetErrorMode(SEM_FAILCRITICALERRORS | SEM_NOOPENFILEERRORBOX);
    wchar_t flag[8];
    quiet = GetEnvironmentVariableW(L"UC_LAUNCHER_QUIET", flag, 8) > 0;
    DWORD n = GetModuleFileNameW(NULL, self, P);
    if (n == 0 || n >= P) return 1;
    wcscpy(root, self);
    wchar_t *slash = wcsrchr(root, L'\\');
    if (slash) slash[1] = L'\0';
    swprintf(upd, P, L"%lsdata\\update\\", root);
    swprintf(exe, P, L"%ls%ls", root, APP_EXE);

    /* A previous update that never confirmed (e.g. the PC was switched off). */
    if (pending_update()) rollback();
    apply_update();

    const wchar_t *args = arguments(GetCommandLineW());
    int restarts = 0;
    for (;;) {
        if (GetFileAttributesW(exe) == INVALID_FILE_ATTRIBUTES && !pending_update()) {
            wchar_t msg[P + 256];
            swprintf(msg, P + 256,
                     L"Cannot find %ls\n\nKeep UniversalConverter.exe next to its \"app\" "
                     L"folder (copy or unzip the whole UniversalConverter folder).", exe);
            message(msg, MB_ICONERROR);
            return 2;
        }
        swprintf(line, 2 * P, L"\"%ls\" %ls", exe, args);

        STARTUPINFOW si;
        PROCESS_INFORMATION pi;
        ZeroMemory(&si, sizeof si);
        si.cb = sizeof si;
        ZeroMemory(&pi, sizeof pi);
        if (!CreateProcessW(exe, line, NULL, NULL, FALSE, 0, NULL, root, &si, &pi)) {
            DWORD err = GetLastError();
            if (pending_update() && restarts++ < 3) {
                rollback();
                continue;
            }
            wchar_t msg[P + 256];
            swprintf(msg, P + 256, L"Cannot start %ls (error %lu).", exe, err);
            message(msg, MB_ICONERROR);
            return 3;
        }
        /* Let the app bring its window to the foreground. */
        AllowSetForegroundWindow(pi.dwProcessId);
        WaitForSingleObject(pi.hProcess, INFINITE);
        DWORD code = 1;
        GetExitCodeProcess(pi.hProcess, &code);
        CloseHandle(pi.hThread);
        CloseHandle(pi.hProcess);

        if (pending_update() && restarts++ < 3) {
            /* The new version exited before confirming that it works. */
            rollback();
            continue;
        }
        if (code == RESTART_CODE && restarts++ < 3) {
            apply_update();
            continue;
        }
        return (int)code;
    }
}
