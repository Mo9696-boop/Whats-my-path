/**
 * Goal options removed in phase 3: the site only covers careers outside academia.
 * New submissions cannot pick them (they are no longer options), but answers stored before
 * may still carry them: every engine function ignores them through activeGoals.
 */
export const RETIRED_GOALS: readonly string[] = ['academia', 'phd', 'postdoc'];

export function activeGoals(goals: readonly string[]): string[] {
  return goals.filter((g) => !RETIRED_GOALS.includes(g));
}
