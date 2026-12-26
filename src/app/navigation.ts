export type AppSection = 'guide' | 'table' | 'map' | 'locations' | 'events' | 'characters' | 'journal' | 'print';

export const navItems: Array<{ id: AppSection; label: string; icon: string }> = [
  { id: 'guide', label: 'Ведення', icon: '▶' },
  { id: 'table', label: 'Стіл пригоди', icon: '⌂' },
  { id: 'map', label: 'Мапа', icon: '⌖' },
  { id: 'locations', label: 'Місця', icon: '▧' },
  { id: 'events', label: 'Події', icon: '✳' },
  { id: 'characters', label: 'Персонажі', icon: '♙' },
  { id: 'journal', label: 'Журнал доказів', icon: '≡' },
  { id: 'print', label: 'Друк', icon: '▤' },
];
