import { Component, inject } from '@angular/core';
import { MatButton } from '@angular/material/button';
import {
  MAT_DIALOG_DATA,
  MatDialogActions,
  MatDialogContent,
  MatDialogRef,
  MatDialogTitle,
} from '@angular/material/dialog';
import { MatIcon } from '@angular/material/icon';
import type { TeamDTO } from '@arsnova/shared-types';
import { DEMO_QUIZ_ID, type QuizSummary } from '../quiz/data/quiz-store.service';
import {
  describeQuizTeams,
  effectiveTeamNames,
  sameQuizTeams,
  type QuizTeamProfile,
} from './quiz-teams';

export interface SessionQuizPickerDialogData {
  quizzes: QuizSummary[];
  sessionProfile: QuizTeamProfile | null;
  participantCount?: number;
  teams?: readonly TeamDTO[];
  emptyRoom?: boolean;
}

export interface SessionQuizPickerResult {
  quizId: string;
  adoptQuizTeams: boolean;
}

@Component({
  selector: 'app-session-quiz-picker-dialog',
  standalone: true,
  imports: [MatButton, MatDialogActions, MatDialogContent, MatDialogTitle, MatIcon],
  templateUrl: './session-quiz-picker-dialog.component.html',
  styleUrls: [
    '../../shared/styles/dialog-title-header.scss',
    './session-quiz-picker-dialog.component.scss',
  ],
})
export class SessionQuizPickerDialogComponent {
  readonly data = inject<SessionQuizPickerDialogData>(MAT_DIALOG_DATA);
  private readonly dialogRef = inject(
    MatDialogRef<SessionQuizPickerDialogComponent, SessionQuizPickerResult | false>,
  );
  private readonly profile = this.data.sessionProfile;
  readonly profileSummary = this.profile
    ? this.data.emptyRoom && !this.profile.teamMode
      ? $localize`:@@sessionQuizPicker.emptyRoomHint:Noch niemand im Raum. Das gewählte Quiz legt die Teamzuordnung fest.`
      : describeQuizTeams(this.profile, this.data.teams)
    : null;

  readonly entries = [...this.data.quizzes]
    .sort((left, right) => Date.parse(right.updatedAt) - Date.parse(left.updatedAt))
    .map((quiz) => {
      const bothTeams = this.profile?.teamMode && quiz.teamMode;
      const direct =
        !this.profile ||
        sameQuizTeams(this.profile, quiz) ||
        (!this.profile.teamMode &&
          quiz.teamMode &&
          (this.data.emptyRoom || (quiz.id === DEMO_QUIZ_ID && quiz.teamAssignment !== 'MANUAL')));
      return {
        quiz,
        direct,
        canKeep: bothTeams && !direct,
        details: describeQuizTeams(quiz),
        hint: this.changeHint(quiz, !!bothTeams && direct),
      };
    });

  pick(quizId: string, adoptQuizTeams = false): void {
    this.dialogRef.close({ quizId, adoptQuizTeams });
  }

  cancel(): void {
    this.dialogRef.close(false);
  }

  quizMetaLabel(quiz: QuizSummary): string {
    return quiz.questionCount === 1
      ? $localize`:@@sessionQuizPicker.questionCountOne:1 Frage`
      : $localize`:@@sessionQuizPicker.questionCountMany:${quiz.questionCount}:count: Fragen`;
  }

  private changeHint(quiz: QuizSummary, unchanged: boolean): string {
    if (!this.profile) return '';
    if (!quiz.teamMode)
      return this.profile.teamMode
        ? $localize`:@@sessionQuizPicker.dissolve:Alle Teamzuordnungen im Raum werden aufgehoben.`
        : '';
    if (unchanged)
      return $localize`:@@sessionQuizPicker.unchanged:Die Teamzuordnung bleibt erhalten.`;
    if (this.data.emptyRoom) return '';
    const n = this.data.participantCount;
    const count = effectiveTeamNames(quiz).length;
    const text = [
      $localize`:@@sessionQuizPicker.redistribute:Die neue Zuordnung verteilt alle im Raum automatisch, auch Personen, die nur Q&A nutzen.`,
    ];
    if (n) {
      const min = Math.floor(n / count);
      const max = Math.ceil(n / count);
      const range = min === max ? String(min) : `${min}–${max}`;
      text.push(
        $localize`:@@sessionQuizPicker.estimate:Aktuell im Raum ${n}:total: · Erwartete Teamgröße ${range}:size:.`,
      );
    }
    if (quiz.teamAssignment === 'MANUAL') {
      text.push(
        $localize`:@@sessionQuizPicker.later:Erst wer später beitritt, wählt das Team selbst.`,
      );
    }
    return text.join(' ');
  }

  adoptLabel(quiz: QuizSummary): string {
    return quiz.teamMode
      ? $localize`:@@sessionQuizPicker.adoptTeam:Teams neu zuordnen`
      : $localize`:@@sessionQuizPicker.adoptSolo:Ohne Teams starten`;
  }
}
