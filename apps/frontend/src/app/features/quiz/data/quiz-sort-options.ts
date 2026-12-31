export const QUIZ_SORT_OPTIONS = [
  { value: 'title-asc', label: $localize`:@@quizList.sortTitleAsc:Titel A–Z` },
  { value: 'title-desc', label: $localize`:@@quizList.sortTitleDesc:Titel Z–A` },
  { value: 'updated-desc', label: $localize`:@@quizList.sortUpdated:Zuletzt geändert` },
  { value: 'created-desc', label: $localize`:@@quizList.sortCreated:Zuletzt erstellt` },
  { value: 'questions-asc', label: $localize`:@@quizList.sortQuestionsAsc:Wenigste Fragen zuerst` },
  { value: 'questions-desc', label: $localize`:@@quizList.sortQuestionsDesc:Meiste Fragen zuerst` },
] as const;
