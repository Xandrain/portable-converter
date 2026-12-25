// Runs before soffice.js, in the worker of LibreOffice and in each of its threads (office.ts
// gives it to the package as soffice.js). LibreOffice has four threads. One that is over only
// comes back between two files, and nothing starts a fifth while LibreOffice waits for it:
// the page then waited forever, on a busy device or with a long document.
if (!self.name?.startsWith("em-pthread")) {
  // The page only uses LibreOfficeKit. The whole application also started, in a thread, at the
  // same time: now and then each of the two waited for the other.
  Module.noInitialRun = true;
  // LibreOffice shares out its work over as many threads as the processor has cores. The
  // package asks for one too, but after LibreOffice has read this.
  (Module.preRun ??= []).push(() => {
    Module.ENV.MAX_CONCURRENCY = "1";
  });
  // One second after a change of the settings, a new thread saved them, in a file that goes
  // away with the page. "*" instead of "!": they are read, and never written.
  Module.onRuntimeInitialized = () => {
    const file = "/instdir/program/fundamentalrc";
    Module.FS.writeFile(file, Module.FS.readFile(file, { encoding: "utf8" }).replace(" user:!", " user:*"));
  };
}
importScripts("soffice.js");
