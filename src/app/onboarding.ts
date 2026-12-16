/** פרופיל חדש שעוד לא בחר איך להתחיל */
export function needsOnboarding(env: { profile: { onboardingDone: boolean; totalXp: number } } | null): boolean {
  return !!env && !env.profile.onboardingDone && env.profile.totalXp === 0;
}
