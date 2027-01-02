import type { AdventureRoute, TransitAnchor } from '../../data/content-types';

export const transitAnchors: readonly TransitAnchor[] = [
  {
    id: 'heimchen-rail-crossing',
    label: 'Перехід біля Heimchenweg',
    note: 'Пішохідний тунель під коліями (OSM) між Heimchenweg/Silostraße і південним боком; поруч Süwag Arena.',
    art: { path: '/assets/locations/vogelviertel-suewag-passage.png', alt: 'Прохід під коліями між Vogelviertel і Süwag' },
  },
  {
    id: 'stadtpark-rail-underpass',
    label: 'Підземний перехід біля Stadtpark',
    note: 'Пішохідний тунель під коліями (OSM) на схід від вокзалу; веде на південь до Altstadt і Main.',
    art: { path: '/assets/locations/stadtpark-rail-underpass.png', alt: 'Підземний перехід під коліями біля Stadtpark' },
  },
  {
    id: 'schloss-riverside-door',
    label: 'Малі двері у стіні набережної',
    note: 'Прихований вхід у замковий комплекс, позначається на мапі лише для ДМ. Веде в підземелля й на стежку вздовж Main до промзони.',
  },
];

export const routes: readonly AdventureRoute[] = [
  { id: 'home-to-club', from: 'home-base', to: 'tennis-club', label: 'Дім — тенісний клуб', access: 'always', defaultWatchCost: 0, dayNote: 'Короткий локальний шлях.', nightNote: 'Світло ліхтаря допомагає помітити сліди.' },
  { id: 'home-to-police', from: 'home-base', to: 'police-station', label: 'Дім — дільниця', access: 'conditional', defaultWatchCost: 1, dayNote: 'Денні завали можуть подовжити перехід.', nightNote: 'У тумані може з’явитися Ліхтар у тумані.' },
  { id: 'club-to-heimchen-crossing', from: 'tennis-club', to: 'heimchen-rail-crossing', label: 'Клуб — залізничний перехід', access: 'conditional', defaultWatchCost: 1, dayNote: 'Перевірити, чи не завалений підхід.', nightNote: 'Можлива зустріч із Ліхтарем у тумані.' },
  { id: 'heimchen-crossing-to-arena', from: 'heimchen-rail-crossing', to: 'industrial-edge', label: 'Перехід — край Süwag Arena', access: 'conditional', defaultWatchCost: 1, dayNote: 'Перетин залізниці в бік арени й промзони.', nightNote: 'Гул може привабити Промислову тінь.' },
  { id: 'heimchen-crossing-to-altstadt', from: 'heimchen-rail-crossing', to: 'altstadt-gateway', label: 'Перехід — Altstadt', access: 'conditional', defaultWatchCost: 1, dayNote: 'Обхідний шлях до Main, якщо вокзал закритий.', nightNote: 'Дорога проходить уздовж зони туману.' },
  { id: 'police-to-school', from: 'police-station', to: 'leibnizschule', label: 'Polizeirevier — Leibnizschule', access: 'always', defaultWatchCost: 0, dayNote: 'Короткий шлях сусідніми вулицями.', nightNote: 'Можлива сцена із Загубленою тінню.' },
  { id: 'police-to-station', from: 'police-station', to: 'hoechst-bahnhof', label: 'Polizeirevier — Bahnhof', access: 'always', defaultWatchCost: 1, dayNote: 'Північний підхід до вокзалу.', nightNote: 'Галерея стає нестабільною після дзвону.' },
  { id: 'school-to-station', from: 'leibnizschule', to: 'hoechst-bahnhof', label: 'Leibnizschule — вокзал', access: 'always', defaultWatchCost: 1, dayNote: 'Короткий шлях зі шкільного боку станції.', nightNote: 'Потяг-привид може закрити галерею.' },
  { id: 'station-to-altstadt', from: 'hoechst-bahnhof', to: 'altstadt-gateway', label: 'Bahnhof — Altstadt', access: 'conditional', defaultWatchCost: 1, dayNote: 'Галерею перекриває поїзд-привид, доки герої не подадуть зелене світло.', nightNote: 'Щойно герої переходять колії, б’є дзвін і настає ніч.' },
  { id: 'police-to-park', from: 'police-station', to: 'stadtpark', label: 'Polizeirevier — Stadtpark', access: 'conditional', defaultWatchCost: 1, dayNote: 'Стан залежить від завалів на вулицях.', nightNote: 'Нічний сигнал чути з боку промислової зони.' },
  { id: 'park-to-hela', from: 'stadtpark', to: 'helene-lange-schule', label: 'Stadtpark — Helene-Lange-Schule', access: 'always', defaultWatchCost: 0, dayNote: 'Короткий пішохідний шлях.', nightNote: 'На карті школи проступають три лінії.' },
  { id: 'park-to-cemetery', from: 'stadtpark', to: 'friedhof-hoechst', label: 'Stadtpark — Friedhof Höchst', access: 'always', defaultWatchCost: 1, dayNote: 'Тихий шлях через прилеглі вулиці.', nightNote: 'Можлива зустріч із Мандрівним мерцем.' },
  { id: 'cemetery-to-station', from: 'friedhof-hoechst', to: 'hoechst-bahnhof', label: 'Friedhof Höchst — Bahnhof', access: 'always', defaultWatchCost: 1, dayNote: 'Пряма дорога від воріт цвинтаря до вокзалу.', nightNote: 'Ліхтар сигнальника хилиться в бік колій, наче знає дорогу.' },
  { id: 'park-to-underpass', from: 'stadtpark', to: 'stadtpark-rail-underpass', label: 'Stadtpark — підземний перехід', access: 'conditional', defaultWatchCost: 1, dayNote: 'Точний підхід буде нанесено після звірки карти.', nightNote: 'Можливий прояв Відображення з озера.' },
  { id: 'park-underpass-to-altstadt', from: 'stadtpark-rail-underpass', to: 'altstadt-gateway', label: 'Підземний перехід — Altstadt', access: 'conditional', defaultWatchCost: 1, dayNote: 'Перехід під залізницею в бік Main.', nightNote: 'Туман робить вихід схожим на інший район.' },
  { id: 'altstadt-to-church', from: 'altstadt-gateway', to: 'justinuskirche', label: 'Altstadt — Justinuskirche', access: 'always', defaultWatchCost: 0, dayNote: 'Пішохідний зв’язок через старе місто.', nightNote: 'Знак дзвону видно у світлі ліхтаря.' },
  { id: 'church-to-caretaker-house', from: 'justinuskirche', to: 'caretaker-house', label: 'Justinuskirche — будинок доглядача', access: 'always', defaultWatchCost: 0, dayNote: 'Короткий прохід у межах комплексу.', nightNote: 'У будинку можна знайти доглядача-привида.' },
  { id: 'church-to-crypts', from: 'justinuskirche', to: 'crypts', label: 'Justinuskirche — крипти', access: 'always', defaultWatchCost: 0, dayNote: 'Вертикальний внутрішній перехід.', nightNote: 'Знак у церкві вказує на сходи.' },
  { id: 'altstadt-to-schloss', from: 'altstadt-gateway', to: 'schloss-upper', label: 'Altstadt — Schloss Höchst', access: 'always', defaultWatchCost: 0, dayNote: 'Вхід через замковий дворик.', nightNote: 'Маяк повернутий у бік промислової зони.' },
  { id: 'schloss-to-dungeons', from: 'schloss-upper', to: 'schloss-dungeons', label: 'Schloss — підземелля', access: 'always', defaultWatchCost: 0, dayNote: 'Кілька спусків дають альтернативні входи.', nightNote: 'Один прохід передає звук установки.' },
  { id: 'schloss-to-riverside-door', from: 'schloss-upper', to: 'schloss-riverside-door', label: 'Schloss — двері набережної', access: 'hidden', defaultWatchCost: 0, dayNote: 'Маленькі двері в стіні біля Main.', nightNote: 'За дверима лунає брязкіт ланцюга.' },
  { id: 'riverside-door-to-dungeons', from: 'schloss-riverside-door', to: 'schloss-dungeons', label: 'Двері набережної — підземелля', access: 'hidden', defaultWatchCost: 0, dayNote: 'Вузький хід одразу за малими дверима.', nightNote: 'Ланцюг чути ближче, ніж хотілося б.' },
  { id: 'industrial-to-riverside-door', from: 'industrial-edge', to: 'schloss-riverside-door', label: 'Промисловий край — двері набережної', access: 'hidden', defaultWatchCost: 1, dayNote: 'Стежка вздовж Main під стіною.', nightNote: 'Стежка вздовж Main: туман стоїть із боку води.' },
  { id: 'altstadt-to-industrial', from: 'altstadt-gateway', to: 'industrial-edge', label: 'Altstadt — промисловий край', access: 'conditional', defaultWatchCost: 1, dayNote: 'Маршрут уздовж Main і закритої межі.', nightNote: 'Небезпечний перехід, можливі істоти.' },
  { id: 'arena-to-industrial', from: 'industrial-edge', to: 'industrial-core', label: 'Край арени — промислове ядро', access: 'conditional', defaultWatchCost: 0, dayNote: 'Доступ за сценарною брамою, без входу до реальних об’єктів.', nightNote: 'Фінальний захід у джерело викривлення.' },
  { id: 'station-to-technical-room', from: 'hoechst-bahnhof', to: 'station-technical-room', label: 'Bahnhof — технічні приміщення', access: 'hidden', defaultWatchCost: 0, dayNote: 'Службові двері біля головного залу.', nightNote: 'Нейтральна істота охороняє «правильні маршрути».' },
];

/* Every way across the railway. All of them stay closed until the ghost train stops at the station. */
export const crossingRouteIds: readonly string[] = ['station-to-altstadt', 'park-underpass-to-altstadt', 'heimchen-crossing-to-altstadt', 'heimchen-crossing-to-arena'];

/* South of the railway it is always night. */
export const southAnchorIds: ReadonlySet<string> = new Set([
  'altstadt-gateway', 'justinuskirche', 'caretaker-house', 'crypts', 'schloss-upper', 'schloss-dungeons', 'schloss-riverside-door', 'industrial-edge', 'industrial-core',
]);

export type TransitAnchorId = (typeof transitAnchors)[number]['id'];
export type MapAnchorId = TransitAnchorId | string;
