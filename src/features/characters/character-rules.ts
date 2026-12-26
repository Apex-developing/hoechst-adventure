import type { AbilityKey, AbilityModifier, AbilityModifiers } from '../campaign/campaign-state';

export const abilityLabels: Record<AbilityKey, string> = {
  strength: 'Сила', dexterity: 'Спритність', constitution: 'Статура',
  intelligence: 'Інтелект', wisdom: 'Мудрість', charisma: 'Харизма',
};
export const abilityKeys = Object.keys(abilityLabels) as AbilityKey[];
export const archetypes = ['Дослідник', 'Майстер на всі руки', 'Опора команди'] as const;
export const archetypeRules: Record<(typeof archetypes)[number], { basic: string; advanced: string }> = {
  Дослідник: { basic: 'Раз за сцену має перевагу, щоб знайти шлях, помітити небезпеку чи пройти непомітно.', advanced: 'На 2-му рівні раз за сцену може поставити ДМ додаткове запитання про автоматично знайдену зачіпку.' },
  'Майстер на всі руки': { basic: 'Раз за сцену має перевагу, щоб полагодити, відчинити чи переналаштувати механізм.', advanced: 'На 2-му рівні раз за сцену складна взаємодія з механізмом коштує одну дію замість двох.' },
  'Опора команди': { basic: 'Дією допомагає союзнику в тій самій зоні: +2 до кидка або −2 шкоди.', advanced: 'На 2-му рівні може допомогти союзнику в сусідній зоні, якщо може докричатися або дотягнутися предметом.' },
};
export const modifierValues: AbilityModifier[] = [-1, 0, 1, 2];
export const skillChoices = [
  'Атлетика', 'Акробатика', 'Схованість', 'Витривалість', 'Розслідування', 'Уважність', 'Виживання', 'Переконання', 'Заспокоєння',
];
export const skillAbility: Record<string, AbilityKey> = {
  Атлетика: 'strength', Акробатика: 'dexterity', Схованість: 'dexterity', Витривалість: 'constitution',
  Розслідування: 'intelligence', Уважність: 'wisdom', Виживання: 'wisdom', Переконання: 'charisma', Заспокоєння: 'charisma',
};
export const archetypeStats: Record<(typeof archetypes)[number], AbilityModifiers> = {
  Дослідник: { strength: 0, dexterity: 2, constitution: 1, intelligence: 1, wisdom: 0, charisma: -1 },
  'Майстер на всі руки': { strength: 0, dexterity: 1, constitution: 0, intelligence: 2, wisdom: -1, charisma: 1 },
  'Опора команди': { strength: 0, dexterity: -1, constitution: 1, intelligence: 0, wisdom: 1, charisma: 2 },
};
