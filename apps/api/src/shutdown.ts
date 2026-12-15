type ShutdownStep = () => unknown;

export const createShutdown = (steps: ShutdownStep[]) => {
  const state: { running: Promise<void> | null } = { running: null };

  const runSteps = async () => {
    for (const step of steps) {
      await Promise.resolve()
        .then(step)
        .catch(() => undefined);
    }
  };

  return () => {
    state.running ??= runSteps();
    return state.running;
  };
};
