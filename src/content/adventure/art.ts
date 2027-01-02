/*
 * Registry of illustration files in public/assets. Content records point to these paths;
 * the registry adds pixel size (for layout without jumps) and a focus point for cropping,
 * and the content validator rejects any art path that is not listed here.
 */
export interface ArtAsset {
  width: number;
  height: number;
  /* CSS object-position used when the frame crops the image. */
  focus: string;
}

export const artAssets: Record<string, ArtAsset> = {
  'assets/items/bicycle-helmet.png': { width: 1024, height: 1024, focus: 'center' },
  'assets/items/chain-link.png': { width: 1024, height: 1024, focus: 'center' },
  'assets/items/fire-extinguisher.png': { width: 1024, height: 1024, focus: 'center' },
  'assets/items/flashlight.png': { width: 1024, height: 1024, focus: 'center' },
  'assets/items/hockey-stick.png': { width: 1024, height: 1024, focus: 'center' },
  'assets/items/nixie-scale.png': { width: 1024, height: 1024, focus: 'center' },
  'assets/items/pocket-notebook.png': { width: 1024, height: 1024, focus: 'center' },
  'assets/items/protective-jacket.png': { width: 1024, height: 1024, focus: 'center' },
  'assets/items/pry-bar.png': { width: 1024, height: 1024, focus: 'center' },
  'assets/items/railway-flare.png': { width: 1024, height: 1024, focus: 'center' },
  'assets/items/spare-batteries.png': { width: 1024, height: 1024, focus: 'center' },
  'assets/items/station-service-key.png': { width: 1024, height: 1024, focus: 'center' },
  'assets/items/tennis-ball.png': { width: 1024, height: 1024, focus: 'center' },
  'assets/items/tennis-racket.png': { width: 1024, height: 1024, focus: 'center' },
  'assets/items/three-node-diagram.png': { width: 1024, height: 1024, focus: 'center' },
  'assets/items/walkie-talkie.png': { width: 1024, height: 1024, focus: 'center' },
  'assets/monsters/bell-jackdaws.png': { width: 1122, height: 1402, focus: 'center 25%' },
  'assets/monsters/dye-wraith.png': { width: 1122, height: 1402, focus: 'center 25%' },
  'assets/monsters/fog-hounds.png': { width: 1122, height: 1402, focus: 'center 25%' },
  'assets/monsters/main-toll-keeper.png': { width: 1122, height: 1402, focus: 'center 25%' },
  'assets/monsters/nidda-nixie.png': { width: 1122, height: 1402, focus: 'center 25%' },
  'assets/monsters/porcelain-chapel.png': { width: 1122, height: 1402, focus: 'center 25%' },
  'assets/items/caretaker-candle.png': { width: 1024, height: 1024, focus: 'center' },
  'assets/items/church-medallion.png': { width: 1024, height: 1024, focus: 'center' },
  'assets/items/krampus-bell.png': { width: 1024, height: 1024, focus: 'center' },
  'assets/items/lighthouse-lens.png': { width: 1024, height: 1024, focus: 'center' },
  'assets/items/porcelain-wheel.png': { width: 1024, height: 1024, focus: 'center' },
  'assets/items/green-glass.png': { width: 1254, height: 1254, focus: 'center' },
  'assets/items/signal-lantern.png': { width: 1254, height: 1254, focus: 'center' },
  'assets/items/toll-coin.png': { width: 1024, height: 1024, focus: 'center' },
  'assets/locations/friedhof-hoechst-old-entrance.png': { width: 1536, height: 1024, focus: 'center' },
  'assets/locations/home.png': { width: 1536, height: 1024, focus: 'center' },
  'assets/locations/helene-lange-schule.png': { width: 1448, height: 1086, focus: 'center' },
  'assets/locations/hoechst-bahnhof-altstadt-exit.png': { width: 1510, height: 1042, focus: 'center' },
  'assets/locations/hoechst-bahnhof-central-hall.png': { width: 1515, height: 1038, focus: 'center' },
  'assets/locations/hoechst-bahnhof-leibniz-exit.png': { width: 1515, height: 1038, focus: 'center' },
  'assets/locations/hoechster-stadtpark-lake.png': { width: 1536, height: 1024, focus: 'center' },
  'assets/locations/industrial-zone-core.png': { width: 1536, height: 1024, focus: 'center' },
  'assets/locations/industrial-zone-edge.png': { width: 1536, height: 1024, focus: 'center' },
  'assets/locations/justinuskirche.png': { width: 1536, height: 1024, focus: 'center' },
  'assets/locations/leibnizschule.png': { width: 1672, height: 941, focus: 'center' },
  'assets/locations/police-station.png': { width: 1544, height: 1019, focus: 'center' },
  'assets/locations/schloss-hoechst.png': { width: 1536, height: 1024, focus: 'center' },
  'assets/locations/stadtpark-rail-underpass.png': { width: 1536, height: 1024, focus: 'center' },
  'assets/locations/tennis-club-restaurant.png': { width: 1798, height: 875, focus: 'center' },
  'assets/locations/vogelviertel-suewag-passage.png': { width: 1536, height: 1024, focus: 'center' },
  'assets/monsters/chain-pursuer.png': { width: 1122, height: 1402, focus: 'center 18%' },
  'assets/monsters/cloakroom-keeper.png': { width: 1122, height: 1402, focus: 'center 5%' },
  'assets/monsters/crypt-guardian.png': { width: 1122, height: 1402, focus: 'center 15%' },
  'assets/monsters/hollow-armor.png': { width: 1122, height: 1402, focus: 'center 5%' },
  'assets/monsters/industrial-shadow.png': { width: 1122, height: 1402, focus: 'center 25%' },
  'assets/monsters/installation-guardian.png': { width: 1122, height: 1402, focus: 'center 20%' },
  'assets/monsters/krampus-at-rift.png': { width: 1122, height: 1402, focus: 'center 30%' },
  'assets/monsters/lighthouse-poltergeist.png': { width: 1122, height: 1402, focus: 'center 40%' },
  'assets/monsters/wandering-dead.png': { width: 1122, height: 1402, focus: 'center 28%' },
  'assets/monsters/wax-acolytes.png': { width: 1122, height: 1402, focus: 'center 18%' },
  'assets/npcs/church-caretaker.png': { width: 1086, height: 1448, focus: 'center 30%' },
  'assets/npcs/radio-operator-krampus.png': { width: 1086, height: 1448, focus: 'center 28%' },
  'assets/npcs/station-keeper.png': { width: 1070, height: 1470, focus: 'center 18%' },
};

export function artKey(path: string) {
  return path.replace(/^\.?\//, '');
}

export function findArtAsset(path: string | null | undefined): ArtAsset | null {
  return path ? artAssets[artKey(path)] ?? null : null;
}

/* Resolves a public file against Vite's base URL so the app also works from a sub-folder. */
export function assetUrl(path: string) {
  const base = import.meta.env?.BASE_URL || '/';
  return (base.endsWith('/') ? base : base + '/') + artKey(path);
}
