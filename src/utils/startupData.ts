export interface StartupDataTask {
  name: string;
  run: () => Promise<void>;
}

export async function runStartupDataTasks(tasks: StartupDataTask[]): Promise<void> {
  let pendingTasks = tasks;

  for (let attempt = 0; attempt < 2 && pendingTasks.length > 0; attempt += 1) {
    const results = await Promise.allSettled(pendingTasks.map(task => task.run()));
    pendingTasks = pendingTasks.filter((_, index) => results[index].status === 'rejected');
  }

  if (pendingTasks.length > 0) {
    throw new Error(`Failed to load startup data collections: ${pendingTasks.map(task => task.name).join(', ')}`);
  }
}
