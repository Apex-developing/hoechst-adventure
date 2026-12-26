import { assetUrl, findArtAsset } from '../content/adventure/art';

interface ArtImageProps {
  path: string | null | undefined;
  alt: string;
  className?: string;
  /* Night tint for scenes that have no separate night illustration yet. */
  tint?: 'night' | null;
  /* Shown in place of the image when no file is assigned yet. */
  placeholder?: string;
  eager?: boolean;
}

export function ArtImage({ path, alt, className, tint, placeholder, eager }: ArtImageProps) {
  const asset = findArtAsset(path);
  if (!path) {
    return <div className={'art-image art-image-missing ' + (className ?? '')} role="img" aria-label={'Зображення ще немає: ' + alt}>
      <span>{placeholder ?? 'Зображення ще не додане'}</span>
    </div>;
  }
  return <div className={'art-image ' + (tint === 'night' ? 'is-night-tint ' : '') + (className ?? '')}>
    <img
      src={assetUrl(path)}
      alt={alt}
      width={asset?.width}
      height={asset?.height}
      loading={eager ? 'eager' : 'lazy'}
      decoding="async"
      style={{ objectPosition: asset?.focus ?? 'center' }}
    />
  </div>;
}
