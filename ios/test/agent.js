(() => {
  const relay = "http://127.0.0.1:8410";
  const boot = Math.random().toString(36).slice(2);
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
