import { useEffect, useMemo, useState, type Dispatch, type DragEvent } from 'react';
import { assetUrl } from '../../content/adventure/art';
import { items } from '../../content/adventure/items';
import { itemKindLabels, itemRarityLabels, itemStatLines } from '../../data/item-labels';
import { nodes } from '../../content/adventure/nodes';
import type { EquipmentSlot, Item } from '../../data/content-types';
import { abilityLabels, abilityKeys, archetypes, archetypeRules, modifierValues, skillChoices, skillAbility, archetypeStats } from './character-rules';
import type { AbilityModifier, AbilityModifiers, CampaignAction, CampaignCharacter, CampaignState, EquipmentPlacement } from '../campaign/campaign-state';

const slotLabels: Record<EquipmentSlot, string> = { hand: 'Руки', head: 'Голова', body: 'Тіло', backpack: 'Рюкзак', pendant: 'Підвіска' };
const itemStatusLabels: Record<string, string> = { available: 'У локації', collected: 'Знайдений', equipped: 'У слоті', used: 'Використаний', 'left-at-base': 'На базі', removed: 'Вилучений' };
const slotCapacities: Record<EquipmentSlot, number> = { hand: 2, head: 1, body: 1, backpack: 4, pendant: 1 };

function defaultStats(archetype: string | null): AbilityModifiers {
  return archetype && archetype in archetypeStats ? archetypeStats[archetype as keyof typeof archetypeStats] : archetypeStats.Дослідник;
}

function hasValidDistribution(stats: AbilityModifiers) {
  const actual = abilityKeys.map((key) => stats[key]).sort().join(',');
  return actual === '-1,0,0,1,1,2';
}

function bodyArmorBonus(equipment: readonly EquipmentPlacement[]) {
  return equipment.reduce((bonus, placement) => {
    const item = items.find((candidate) => candidate.id === placement.itemId);
    return bonus + (placement.slot === 'body' ? item?.armorBonus ?? 0 : 0);
  }, 0);
}

function recalculate(character: CampaignCharacter, updates: Partial<CampaignCharacter> = {}): CampaignCharacter {
  const merged = { ...character, ...updates, equipment: updates.equipment ?? character.equipment ?? [] };
  const stats = merged.abilityMods ?? defaultStats(merged.archetype);
  const baseHp = Math.max(8, 10 + stats.constitution) + (merged.level === 2 ? 5 : 0);
  const armorClass = 10 + stats.dexterity + bodyArmorBonus(merged.equipment);
  const maxHp = updates.maxHp ?? baseHp;
  const levelGain = character.level === 1 && merged.level === 2 ? 5 : 0;
  return { ...merged, maxHp, armorClass, hp: Math.max(0, Math.min(updates.hp ?? merged.hp + levelGain, maxHp)) };
}

function displayModifier(value: number) { return value > 0 ? '+' + value : String(value); }

function occupiedAt(equipment: readonly EquipmentPlacement[], slot: EquipmentSlot, position: number) {
  return equipment.some((placement) => {
    if (placement.slot !== slot) return false;
    const placedItem = items.find((item) => item.id === placement.itemId);
    const cost = placedItem?.slotCostBySlot?.[slot] ?? placedItem?.slotCost ?? 1;
    return position >= placement.position && position < placement.position + cost;
  });
}

function placementFits(equipment: readonly EquipmentPlacement[], item: Item, slot: EquipmentSlot, position: number, ignoreItemId?: string) {
  if (slot !== 'backpack' && item.slot !== slot) return false;
  const cost = item.slotCostBySlot?.[slot] ?? item.slotCost;
  if (position < 0 || position + cost > slotCapacities[slot]) return false;
  const occupied = equipment.filter((placement) => placement.itemId !== ignoreItemId);
  return Array.from({ length: cost }, (_, offset) => position + offset).every((cell) => !occupiedAt(occupied, slot, cell));
}

function findPlacement(equipment: readonly EquipmentPlacement[], item: Item): EquipmentPlacement | null {
  const slots: EquipmentSlot[] = item.slot === 'backpack' ? ['backpack'] : [item.slot, 'backpack'];
  for (const slot of slots) {
    for (let position = 0; position < slotCapacities[slot]; position += 1) {
      if (placementFits(equipment, item, slot, position)) return { itemId: item.id, slot, position };
    }
  }
  return null;
}

export function CharacterSheetsView({ campaign, dispatch }: { campaign: CampaignState; dispatch: Dispatch<CampaignAction> }) {
  const [selectedId, setSelectedId] = useState(campaign.characters[0]?.id ?? '');
  const [nameDraft, setNameDraft] = useState('');
  const [archetypeDraft, setArchetypeDraft] = useState<(typeof archetypes)[number]>('Дослідник');
  const [newSkills, setNewSkills] = useState<string[]>(['Розслідування', 'Уважність', 'Переконання']);
  const [skillDraft, setSkillDraft] = useState<string[]>([]);
  const [characterNameDraft, setCharacterNameDraft] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [abilityDraft, setAbilityDraft] = useState<AbilityModifiers>(archetypeStats.Дослідник);
  const [flippedItemId, setFlippedItemId] = useState('');
  const [hoveredItemId, setHoveredItemId] = useState('');
  const [goalDraft, setGoalDraft] = useState('');

  const character = campaign.characters.find((entry) => entry.id === selectedId) ?? campaign.characters[0] ?? null;
  const selectedAbilityMods = character?.abilityMods ?? defaultStats(character?.archetype ?? null);
  const currentNode = nodes.find((node) => node.id === campaign.currentAnchorId);
  const [showAllItems, setShowAllItems] = useState(false);
  /* Players look at this screen too, so finds from later scenes stay out of sight. */
  const assignedItems = useMemo(() => items.filter((item) => showAllItems || (campaign.itemStatuses[item.id] ?? 'available') !== 'available'), [campaign.itemStatuses, showAllItems]);

  useEffect(() => {
    if (character) {
      setCharacterNameDraft(character.name);
      setAbilityDraft(character.abilityMods ?? defaultStats(character.archetype));
      setGoalDraft(character.personalGoal ?? '');
      setSkillDraft([...character.trainedSkills]);
    }
  }, [character]);

  function save(updates: Partial<CampaignCharacter>) {
    if (!character) return;
    if (updates.name !== undefined && !updates.name.trim()) return;
    const updated = recalculate(character, updates);
    dispatch({ type: 'upsert-character', character: updated });
  }

  function saveCharacterName() {
    if (!character) return;
    const cleanName = characterNameDraft.trim();
    if (!cleanName) {
      setCharacterNameDraft(character.name);
      return;
    }
    if (cleanName !== character.name) save({ name: cleanName });
  }

  function createCharacter() {
    const cleanName = nameDraft.trim();
    if (!cleanName) { setError('Вкажіть ім’я героя.'); return; }
    if (newSkills.length !== 3) { setError('Оберіть рівно три навички.'); return; }
    const stats = archetypeStats[archetypeDraft];
    const maxHp = Math.max(8, 10 + stats.constitution);
    const id = typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : 'hero-' + Date.now().toString(36);
    const fresh: CampaignCharacter = {
      id, name: cleanName, archetype: archetypeDraft, level: 1, hp: maxHp, maxHp, armorClass: 10 + stats.dexterity,
      trainedSkills: [...newSkills], itemIds: [], abilityMods: stats, personalGoal: '', equipment: [],
    };
    dispatch({ type: 'upsert-character', character: fresh });
    setSelectedId(id);
    setNameDraft('');
    setError('');
  }

  function toggleSkill(skill: string, current: string[], update: (next: string[]) => void) {
    if (current.includes(skill)) update(current.filter((entry) => entry !== skill));
    else if (current.length < 3) update([...current, skill]);
  }

  function equip(item: Item, slot?: EquipmentSlot, position?: number) {
    if (!character) return;
    if (campaign.characters.some((entry) => entry.id !== character.id && entry.equipment?.some((placement) => placement.itemId === item.id))) {
      setNotice('Цей предмет уже спорядив інший герой.'); return;
    }
    const currentEquipment = character.equipment ?? [];
    const target = slot === undefined
      ? findPlacement(currentEquipment, item)
      : placementFits(currentEquipment, item, slot, position ?? 0, item.id) ? { itemId: item.id, slot, position: position ?? 0 } : null;
    if (!target) { setNotice('Немає вільних сумісних слотів для «' + item.name + '».'); return; }
    if (campaign.itemStatuses[item.id] !== 'collected' && campaign.itemStatuses[item.id] !== 'equipped') {
      setNotice('Спочатку позначте предмет як знайдений у його локації.'); return;
    }
    const equipment = [...currentEquipment.filter((placement) => placement.itemId !== item.id), target];
    save({ equipment });
    setNotice('Предмет розміщено: ' + slotLabels[target.slot].toLowerCase() + '.');
  }

  function unequip(itemId: string) {
    if (!character) return;
    save({ equipment: (character.equipment ?? []).filter((placement) => placement.itemId !== itemId) });
  }

  function handleDrop(event: DragEvent<HTMLDivElement>, slot: EquipmentSlot, position: number) {
    event.preventDefault();
    const item = items.find((candidate) => candidate.id === event.dataTransfer.getData('text/plain'));
    if (item) equip(item, slot, position);
  }

  function saveAbilityDraft() {
    if (!character || !hasValidDistribution(abilityDraft)) return;
    save({ abilityMods: { ...abilityDraft } });
    setNotice('Модифікатори й похідні HP/КЗ збережено.');
  }

  function saveSkillDraft() {
    if (!character || skillDraft.length !== 3) return;
    save({ trainedSkills: [...skillDraft] });
    setNotice('Три навчені навички збережено.');
  }

  function pickUp(item: Item) {
    if (!item.nodeIds.includes(campaign.currentAnchorId)) return;
    dispatch({ type: 'set-item-status', itemId: item.id, status: 'collected' });
    setNotice('Предмет «' + item.name + '» додано до спорядження групи.');
  }

  const equipment = character?.equipment ?? [];
  const carriedItemIds = new Set(equipment.map((placement) => placement.itemId));

  return <div className="character-sheets-workspace">
    <div className="character-sheet-tools print-hidden">
      <div><p className="eyebrow">ГЕРОЇ КАМПАНІЇ</p><p className="character-sheet-explainer">Аркуші для ДМ і друку гравцям. Спорядження спільне для однієї кампанії: предмет не може лежати у двох рюкзаках.</p></div>
      <button type="button" className="secondary-button" disabled={!character} onClick={() => window.print()}>Друкувати аркуш A4</button>
    </div>

    <div className="character-sheet-layout print-hidden">
      <aside className="character-roster panel">
        <div className="panel-heading"><div><p className="eyebrow">СПИСОК</p><h3>Персонажі · {campaign.characters.length}</h3></div></div>
        {campaign.characters.length === 0
          ? <p className="empty-state">Ще немає героїв. Створіть першого для цієї кампанії.</p>
          : <div className="character-roster-list">{campaign.characters.map((entry) => <button key={entry.id} type="button" className={entry.id === character?.id ? 'is-selected' : ''} onClick={() => setSelectedId(entry.id)}><strong>{entry.name}</strong><span>{entry.archetype ?? 'Архетип не вибрано'} · рівень {entry.level}</span><small>{entry.hp}/{entry.maxHp} HP · КЗ {entry.armorClass}</small></button>)}</div>}
        <form className="character-create-form" onSubmit={(event) => { event.preventDefault(); createCharacter(); }}>
          <p className="eyebrow">НОВИЙ ГЕРОЙ</p>
          <label>Ім’я<input value={nameDraft} onChange={(event) => setNameDraft(event.target.value)} placeholder="Наприклад, Марта" maxLength={36} /></label>
          <label>Архетип<select value={archetypeDraft} onChange={(event) => setArchetypeDraft(event.target.value as (typeof archetypes)[number])}>{archetypes.map((entry) => <option key={entry}>{entry}</option>)}</select></label>
          <fieldset><legend>Три навички · {newSkills.length}/3</legend><div className="skill-choice-grid">{skillChoices.map((skill) => <label key={skill}><input type="checkbox" checked={newSkills.includes(skill)} onChange={() => toggleSkill(skill, newSkills, setNewSkills)} /><span>{skill}</span></label>)}</div></fieldset>
          {error && <p className="inline-error">{error}</p>}
          <button type="submit" className="primary-button">Створити аркуш <span aria-hidden="true">＋</span></button>
        </form>
      </aside>

      {character ? <section className="character-sheet-panel panel" aria-label={'Аркуш персонажа ' + character.name}>
        <header className="character-sheet-heading">
          <div><p className="eyebrow">АРКУШ ГЕРОЯ · {campaign.mode === 'solo' ? 'СОЛО' : 'ГРУПА'}</p><label className="character-name-control"><span className="visually-hidden">Ім’я героя</span><input aria-label="Ім’я героя" value={characterNameDraft} maxLength={36} onChange={(event) => setCharacterNameDraft(event.target.value)} onBlur={saveCharacterName} /></label></div>
          <div className="character-sheet-heading-controls"><label>Архетип<select value={character.archetype ?? archetypes[0]} onChange={(event) => save({ archetype: event.target.value })}>{archetypes.map((entry) => <option key={entry}>{entry}</option>)}</select></label><label>Рівень<select value={character.level} onChange={(event) => save({ level: Number(event.target.value) as 1 | 2 })}><option value={1}>1</option><option value={2}>2 · після віхи</option></select></label></div>
        </header>

        <p className="character-archetype-feature"><strong>{character.archetype ?? archetypes[0]}:</strong> {character.level === 2 ? archetypeRules[character.archetype as (typeof archetypes)[number]]?.advanced ?? archetypeRules.Дослідник.advanced : archetypeRules[character.archetype as (typeof archetypes)[number]]?.basic ?? archetypeRules.Дослідник.basic}</p>
        <div className="character-vitals">
          <label className="character-hp">HP<input type="number" min="0" max={character.maxHp} value={character.hp} onChange={(event) => save({ hp: Number(event.target.value) })} /><span>/ {character.maxHp}</span></label>
          <div className="character-ac"><span>КЗ</span><strong>{character.armorClass}</strong><small>10 + Спритність{bodyArmorBonus(equipment) ? ' + захист тіла' : ''}</small></div>
          <div className="character-skill-bonus"><span>Майстерність</span><strong>+2</strong><small>навчена навичка</small></div>
        </div>

        <section className="character-sheet-section"><div className="character-section-title"><h3>Характеристики</h3><span>набір +2, +1, +1, 0, 0, −1</span></div>
          <div className="ability-grid">{abilityKeys.map((key) => <label key={key}><span>{abilityLabels[key]}</span><select value={abilityDraft[key]} onChange={(event) => setAbilityDraft((current) => ({ ...current, [key]: Number(event.target.value) as AbilityModifier }))}>{modifierValues.map((value) => <option key={value} value={value}>{displayModifier(value)}</option>)}</select></label>)}</div>
          {!hasValidDistribution(abilityDraft) && <p className="inline-note">Розподіл має містити кожне значення набору. Поточні зміни ще не збережено.</p>}
          {hasValidDistribution(abilityDraft) && JSON.stringify(abilityDraft) !== JSON.stringify(selectedAbilityMods) && <button className="secondary-button" type="button" onClick={saveAbilityDraft}>Зберегти розподіл</button>}
        </section>

        <section className="character-sheet-section"><div className="character-section-title"><h3>Навчені навички</h3><span>{skillDraft.length}/3</span></div>
          <div className="character-trained-skills">{skillChoices.map((skill) => <label key={skill}><input type="checkbox" checked={skillDraft.includes(skill)} disabled={!skillDraft.includes(skill) && skillDraft.length >= 3} onChange={() => toggleSkill(skill, skillDraft, setSkillDraft)} /><span>{skill}</span><small>{abilityLabels[skillAbility[skill]]}</small></label>)}</div>
          {skillDraft.length === 3 && JSON.stringify(skillDraft) !== JSON.stringify(character.trainedSkills) && <button className="secondary-button" type="button" onClick={saveSkillDraft}>Зберегти три навички</button>}
          {skillDraft.length !== 3 && <p className="inline-note">Оберіть рівно три навички; поточні зміни ще не збережено.</p>}
        </section>

        <section className="character-sheet-section"><div className="character-section-title"><h3>Особиста мета</h3><span>для ролі й відтворення</span></div><textarea className="character-goal" value={goalDraft} maxLength={180} placeholder="Чого герой хоче досягти цієї ночі?" onChange={(event) => setGoalDraft(event.target.value)} onBlur={() => save({ personalGoal: goalDraft })} /></section>

        <section className="character-sheet-section equipment-section"><div className="character-section-title"><h3>Спорядження</h3><span>перетягніть картку або натисніть «Розмістити»</span></div>
          <div className="equipment-slots">{(['hand', 'head', 'body', 'backpack', 'pendant'] as EquipmentSlot[]).map((slot) => <div key={slot} className={'equipment-slot-group slot-' + slot}>
            <div className="equipment-slot-heading"><strong>{slotLabels[slot]}</strong><span>{slotCapacities[slot]} {slot === 'backpack' ? 'слоти' : 'місце'}</span></div>
            <div className={'equipment-cells ' + (slot === 'backpack' ? 'is-backpack' : '')} style={{ gridTemplateColumns: `repeat(${slotCapacities[slot]}, minmax(0, 1fr))` }}>
              {Array.from({ length: slotCapacities[slot] }, (_, position) => {
                const placed = equipment.find((entry) => entry.slot === slot && entry.position === position);
                const placedItem = placed ? items.find((entry) => entry.id === placed.itemId) : undefined;
                if (placedItem) {
                  const placementCost = placedItem.slotCostBySlot?.[slot] ?? placedItem.slotCost;
                  return <div key={position} className="equipment-cell is-filled" style={{ gridColumn: `${position + 1} / span ${Math.min(placementCost, slotCapacities[slot] - position)}` }} onDragOver={(event) => event.preventDefault()} onDrop={(event) => handleDrop(event, slot, position)}><strong>{placedItem.name}</strong><small>{placementCost} слот · {slotLabels[slot]}</small><button type="button" aria-label={'Зняти ' + placedItem.name} onClick={() => unequip(placedItem.id)}>Зняти</button></div>;
                }
                if (occupiedAt(equipment, slot, position)) return null;
                return <div key={position} className="equipment-cell is-empty" onDragOver={(event) => event.preventDefault()} onDrop={(event) => handleDrop(event, slot, position)}><span>{slot === 'backpack' ? `Місце ${position + 1}` : 'Порожньо'}</span><small>Перетягніть сюди</small></div>;
              })}
            </div>
          </div>)}</div>
          <div className="inventory-heading"><h4>{showAllItems ? 'Усі речі пригоди' : 'Знайдені речі'}</h4><span>{currentNode?.mapLabel ?? 'поточна точка'}</span></div>
          {notice && <p className="inventory-notice" role="status">{notice}</p>}
          {!showAllItems && assignedItems.length === 0 && <p className="empty-state">Герої ще нічого не знайшли.</p>}
          <button type="button" className="secondary-button" onClick={() => setShowAllItems(!showAllItems)}>{showAllItems ? 'Показати лише знайдені речі' : 'Показати всі речі пригоди (для ведучого)'}</button>
          <div className="item-card-grid">{assignedItems.map((item) => {
            const status = campaign.itemStatuses[item.id] ?? 'available';
            const placed = carriedItemIds.has(item.id);
            const baseAnchorId = campaign.mode === 'solo' ? 'home-base' : 'police-station';
            const here = status === 'left-at-base' ? campaign.currentAnchorId === baseAnchorId : item.nodeIds.includes(campaign.currentAnchorId);
            const remaining = item.uses === undefined ? undefined : campaign.itemUsesRemaining?.[item.id] ?? item.uses;
            const canEquip = status === 'collected' || status === 'equipped';
            const faceBack = flippedItemId === item.id || hoveredItemId === item.id;
            const locationNames = status === 'left-at-base'
              ? campaign.mode === 'solo' ? 'База · дім' : 'База · поліцейська дільниця'
              : item.nodeIds.map((id) => nodes.find((node) => node.id === id)?.mapLabel).filter(Boolean).join(', ');
            return <article className={'item-card ' + (faceBack ? 'is-flipped' : '')} key={item.id} draggable={canEquip} onDragStart={(event) => event.dataTransfer.setData('text/plain', item.id)} onMouseEnter={() => setHoveredItemId(item.id)} onMouseLeave={() => setHoveredItemId('')}>
              <button type="button" className="item-card-face" onFocus={() => setHoveredItemId(item.id)} onBlur={() => setHoveredItemId('')} onClick={() => setFlippedItemId((current) => current === item.id ? '' : item.id)} aria-expanded={faceBack} aria-label={`${faceBack ? 'Ефект предмета' : 'Опис предмета'}: ${item.name}`}>
                <span className="item-card-rotor">
                  <span className="item-card-face-front" aria-hidden={faceBack}>
                    <span className="item-card-art" role="img" aria-label={item.art.alt}>{item.art.path ? <img src={assetUrl(item.art.path)} alt="" /> : <b aria-hidden="true">{item.slot === 'hand' ? '⌁' : item.slot === 'pendant' ? '✧' : item.slot === 'head' ? '◉' : item.slot === 'body' ? '▤' : '▧'}</b>}</span>
                    <span className="item-card-title">{item.name}</span><span className="item-card-kind">{itemKindLabels[item.kind]} · {itemRarityLabels[item.rarity]}</span><span className="item-card-copy">{item.description}</span><span className="item-card-hint">ЛИЦЕ · НАВЕДІТЬ АБО НАТИСНІТЬ</span>
                  </span>
                  <span className="item-card-face-back" aria-hidden={!faceBack}>
                    <span className="item-card-art" aria-hidden="true"><b>✧</b></span>
                    <span className="item-card-title">{item.name} · ЕФЕКТ</span><span className="item-card-copy">{item.effect}{itemStatLines(item).map((line) => <span className="item-card-stat" key={line.label}><b>{line.label}:</b> {line.text}</span>)}</span><span className="item-card-hint">ЗВОРОТ · НАТИСНІТЬ ЩОБ ПОВЕРНУТИ</span>
                  </span>
                </span>
              </button>
              <div className="item-card-meta"><span>{item.slotCostBySlot?.backpack && item.slotCostBySlot.backpack !== item.slotCost ? `${item.slotCost} рука · ${item.slotCostBySlot.backpack} рюкзак` : `${slotLabels[item.slot]} · ${item.slotCost} слот`}</span><span>{itemStatusLabels[status]} · {remaining === undefined ? locationNames : `${remaining}/${item.uses}`}</span></div>
              <div className="item-card-actions">
                {status === 'available' && <button type="button" disabled={!here} onClick={() => pickUp(item)}>{here ? 'Забрати' : 'У ' + (locationNames || 'іншій локації')}</button>}
                {canEquip && !placed && <button type="button" onClick={() => equip(item)}>Розмістити</button>}
                {placed && <button type="button" onClick={() => unequip(item.id)}>Зняти</button>}
                {remaining !== undefined && remaining > 0 && canEquip && <button type="button" onClick={() => { dispatch({ type: 'consume-item', itemId: item.id }); setNotice('Витрату записано; ДМ застосовує ефект із картки предмета.'); }}>Використати</button>}
                {status === 'left-at-base' && <button type="button" disabled={!here} onClick={() => { dispatch({ type: 'set-item-status', itemId: item.id, status: 'collected' }); setNotice('Предмет знову взято з бази.'); }}>Забрати з бази</button>}
                {status === 'used' && <span className="item-used-label">Вичерпано</span>}
                {remaining !== undefined && item.uses !== undefined && remaining < item.uses && <button type="button" onClick={() => { dispatch({ type: 'restore-item-use', itemId: item.id }); setNotice('Використання повернуто.'); }}>Повернути використання</button>}
              </div>
            </article>;
          })}</div>
        </section>
        <div className="character-sheet-footer"><span>HP = 10 + Статура (мін. 8); рівень 2 додає 5 HP. КЗ = 10 + Спритність + захист тіла.</span><button type="button" className="small-danger-button" onClick={() => { dispatch({ type: 'remove-character', characterId: character.id }); setSelectedId(campaign.characters.find((entry) => entry.id !== character.id)?.id ?? ''); }}>Вилучити героя</button></div>
      </section> : <section className="empty-character-panel panel"><div className="placeholder-icon">♙</div><h2>Перший герой</h2><p>Створіть персонажа зліва. Набір модифікаторів і три навички відповідають правилам пригоди.</p></section>}
    </div>

    {character && <article className="print-character-sheet" aria-label="Друкований аркуш персонажа">
      <header><div><p>HÖCHST ADVENTURE · АРКУШ ГЕРОЯ</p><h1>{character.name}</h1></div><div className="print-character-badges"><span>{character.archetype ?? 'Без архетипу'}</span><span>РІВЕНЬ {character.level}</span></div></header>
      <div className="print-vitals"><div><small>HP</small><strong>{character.hp} / {character.maxHp}</strong></div><div><small>КЗ</small><strong>{character.armorClass}</strong></div><div><small>МАЙСТЕРНІСТЬ</small><strong>+2</strong></div></div>
      <section><h2>Характеристики</h2><div className="print-abilities">{abilityKeys.map((key) => <div key={key}><small>{abilityLabels[key]}</small><strong>{displayModifier(selectedAbilityMods[key])}</strong></div>)}</div></section>
      <section><h2>Здібність архетипу</h2><p className="print-archetype-rule">{character.level === 2 ? archetypeRules[character.archetype as (typeof archetypes)[number]]?.advanced ?? archetypeRules.Дослідник.advanced : archetypeRules[character.archetype as (typeof archetypes)[number]]?.basic ?? archetypeRules.Дослідник.basic}</p></section>
      <section><h2>Навчені навички</h2><div className="print-skills">{skillChoices.map((skill) => <span className={character.trainedSkills.includes(skill) ? 'is-trained' : ''} key={skill}>{character.trainedSkills.includes(skill) ? '☑' : '□'} {skill} <small>({abilityLabels[skillAbility[skill]]})</small></span>)}</div></section>
      <section><h2>Особиста мета</h2><p className="print-goal">{character.personalGoal || '____________________________________________________________'}</p></section>
      <section><h2>Спорядження</h2><div className="print-equipment-grid">{(['hand', 'head', 'body', 'backpack', 'pendant'] as EquipmentSlot[]).map((slot) => <div key={slot}><strong>{slotLabels[slot]} · {slotCapacities[slot]}</strong><ul>{equipment.filter((placement) => placement.slot === slot).map((placement) => <li key={placement.itemId}>{items.find((item) => item.id === placement.itemId)?.name ?? placement.itemId}</li>)}{equipment.filter((placement) => placement.slot === slot).length === 0 && <li className="print-empty-slot">________________________</li>}</ul></div>)}</div></section>
      <footer>Імпровізована дія: 1 дія · Перевірка: d20 + характеристика (+2, якщо навичка навчена). У цій пригоді герої не гинуть.</footer>
    </article>}
  </div>;
}
