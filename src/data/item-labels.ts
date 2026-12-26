import type { Item, ItemKind, ItemRarity } from './content-types';

export const itemKindLabels: Record<ItemKind, string> = {
  gear: 'Спорядження',
  weapon: 'Зброя',
  armor: 'Захист',
  consumable: 'Витратне',
  artifact: 'Артефакт',
};

export const itemRarityLabels: Record<ItemRarity, string> = {
  common: 'звичайний',
  uncommon: 'незвичайний',
  rare: 'рідкісний',
  legendary: 'легендарний',
};

/* Short stat lines for the back of an item card, in reading order. */
export function itemStatLines(item: Item): { label: string; text: string }[] {
  const lines: { label: string; text: string }[] = [];
  if (item.attack) lines.push({ label: 'Атака', text: `${item.attack.bonus ? '+' + item.attack.bonus + ' · ' : ''}шкода ${item.attack.damage}. ${item.attack.property}` });
  if (item.armorBonus) lines.push({ label: 'Захист', text: `+${item.armorBonus} до КЗ` });
  if (item.uses !== undefined) lines.push({ label: 'Заряди', text: `${item.uses}${item.recharge ? '. ' + item.recharge : ''}` });
  else if (item.recharge) lines.push({ label: 'Відновлення', text: item.recharge });
  if (item.storyRole) lines.push({ label: 'У сюжеті', text: item.storyRole });
  if (item.drawback) lines.push({ label: 'Ціна', text: item.drawback });
  return lines;
}
