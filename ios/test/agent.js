(() => {
  const relay = "http://127.0.0.1:8410";
  const boot = Math.random().toString(36).slice(2);
  const problems = (window.testProblems = []);
  const note = (kind) => (...parts) => problems.push(`${kind}: ${parts.map((part) => part?.stack ?? part?.message ?? String(part)).join(" ")}`.slice(0, 400));
  const logError = console.error;
  console.error = (...parts) => { note("console")(...parts); logError.apply(console, parts); };
  window.addEventListener("error", (event) => note("error")(event.error ?? event.message));
  window.addEventListener("unhandledrejection", (event) => note("rejection")(event.reason));
  const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const AsyncFunction = (async () => {}).constructor;

  async function answer({ id, code }) {
    let result;
    try {
      result = { value: await new AsyncFunction(code)() };
    } catch (error) {
      result = { error: String(error) };
    }
    await fetch(`${relay}/result`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, boot, ...result }),
    });
  }

  (async () => {
    for (;;) {
      try {
        const task = await (await fetch(`${relay}/next?boot=${boot}&t=${Date.now()}`)).json();
        if (task.id) await answer(task);
      } catch (error) {
        console.log("agent", String(error));
      }
      await pause(150);
    }
  })();
})();
