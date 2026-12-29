// A parent may withhold the outlet until access and quiz loading succeed.
export function canDeactivateQuiz(component: { canDeactivate(): Promise<boolean> } | null) {
  return component?.canDeactivate() ?? true;
}
