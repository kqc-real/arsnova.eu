import { DEFAULT_TEAM_COUNT, type TeamAssignment, type TeamDTO } from '@arsnova/shared-types';

export interface QuizTeamProfile {
  teamMode?: boolean;
  teamCount?: number | null;
  teamAssignment?: TeamAssignment | null;
  teamNames?: readonly string[] | null;
}

// Gleiche Reihenfolge und Ersatznamen wie buildEffectiveTeamNames im Session-Router.
export function effectiveTeamNames(profile: QuizTeamProfile): string[] {
  if (!profile.teamMode) return [];
  const names = profile.teamNames?.map((name) => name.trim()).filter(Boolean);
  return Array.from(
    { length: Math.min(8, Math.max(2, profile.teamCount ?? DEFAULT_TEAM_COUNT)) },
    (_, i) => names?.[i] ?? `Team ${String.fromCharCode(65 + i)}`,
  );
}

export function sameQuizTeams(left: QuizTeamProfile, right: QuizTeamProfile): boolean {
  const names = effectiveTeamNames(left);
  const other = effectiveTeamNames(right);
  return (
    names.length === other.length &&
    (!names.length || (left.teamAssignment ?? 'AUTO') === (right.teamAssignment ?? 'AUTO')) &&
    names.every((name, index) => name === other[index])
  );
}

export function describeQuizTeams(
  profile: QuizTeamProfile,
  teams: readonly TeamDTO[] = [],
): string {
  const names = effectiveTeamNames(profile);
  if (!names.length) return $localize`:@@sessionQuizPicker.solo:Einzelmodus`;
  const count = $localize`:@@sessionQuizPicker.teams:${names.length}:count: Teams`;
  const assignment =
    profile.teamAssignment === 'MANUAL'
      ? $localize`:@@sessionQuizPicker.manual:Teamwahl beim Beitritt`
      : $localize`:@@sessionQuizPicker.automatic:Automatische Zuteilung`;
  const list = names.map((name) => {
    const size = teams.find((team) => team.name === name)?.memberCount;
    return size === undefined ? name : `${name} (${size})`;
  });
  return [count, assignment, list.join(', ')].join(' · ');
}
