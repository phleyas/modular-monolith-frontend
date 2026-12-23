export const runs = (count: number) => (process.env.STRYKER_MUTATOR_WORKER ? Math.ceil(count / 10) : count);
