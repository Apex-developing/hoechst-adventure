/* The content uses the short table mark «DC 12»; a first-time DM reads it as a word. */
export function plainRules(text: string) {
  return text.replace(/\bDC (\d+)/g, 'складність $1');
}
