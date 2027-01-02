export interface StartupDataTask {
  name: string;
  run: () => Promise<void>;
}

export async function runStartupDataTasks(tasks: StartupDataTask[]): Promise<void> {
  let pendingTasks = tasks;
  const lastErrors = new Map<string, unknown>();

  for (let attempt = 0; attempt < 2 && pendingTasks.length > 0; attempt += 1) {
    const results = await Promise.allSettled(pendingTasks.map(task => task.run()));
    pendingTasks = pendingTasks.filter((task, index) => {
      const result = results[index];
      if (result.status === 'fulfilled') {
        lastErrors.delete(task.name);
        return false;
      }

      lastErrors.set(task.name, result.reason);
      return true;
    });
  }

  if (pendingTasks.length > 0) {
    const failedNames = pendingTasks.map(task => task.name);
    const failures = pendingTasks.map(task =>
      new Error(`Startup data collection "${task.name}" failed.`, { cause: lastErrors.get(task.name) })
    );
    throw new AggregateError(
      failures,
      `Failed to load startup data collections: ${failedNames.join(', ')}`
    );
  }
}
