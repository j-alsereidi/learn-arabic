import React, { useEffect, useState } from 'react';
import { UserRound } from 'lucide-react';

// ---- The colour of a profile picture: its most vivid pixels, as a hue and a saturation ----
// The picture is drawn at 32x32; pixels that are too dark (L < .15), too light (L > .85) or grey (S < .2) are
// skipped and the rest averaged (hue as an angle, weighted by saturation). Lightness is left to the CSS, which sets
// it per theme so text on the colour always reads. No picture, or one the browser won't let us read (no CORS):
// a hue from the name, so each person still gets their own.
const rgbToHsl = (r, g, b) => {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2, d = max - min;
  if (!d) return [0, 0, l];
  const s = d / (1 - Math.abs(2 * l - 1));
  const h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [(h * 60 + 360) % 360, s, l];
};
// no picture: purple for a guest, else a hue from the name, kept out of the violets (250-330) so it can't be taken
// for a guest's
const hueOf = (text) => {
  if (!text) return 268;
  const h = [...text].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 280, 7);
  return h < 250 ? h : h + 80;
};

export function pictureColour(img) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 32;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(img, 0, 0, 32, 32);
  const px = ctx.getImageData(0, 0, 32, 32).data; // throws on a picture from another origin without CORS
  let x = 0, y = 0, sat = 0, n = 0;
  for (let i = 0; i < px.length; i += 4) {
    if (px[i + 3] < 128) continue;
    const [h, s, l] = rgbToHsl(px[i], px[i + 1], px[i + 2]);
    if (l < 0.15 || l > 0.85 || s < 0.2) continue;
    x += Math.cos(h * Math.PI / 180) * s; y += Math.sin(h * Math.PI / 180) * s; sat += s; n += 1;
  }
  if (n < 8) return null; // a grey or black-and-white picture: no colour worth taking
  return { h: Math.round((Math.atan2(y, x) * 180 / Math.PI + 360) % 360), s: Math.round(Math.min(0.85, Math.max(0.35, sat / n)) * 100) };
}

export function usePictureColour(src, name) {
  const fallback = { h: hueOf(name), s: 55 };
  const [colour, setColour] = useState(fallback);
  useEffect(() => {
    if (!src) { setColour({ h: hueOf(name), s: 55 }); return undefined; }
    let live = true;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.referrerPolicy = 'no-referrer';
    img.onload = () => { try { const c = pictureColour(img); if (live && c) setColour(c); } catch { /* tainted: keep the name's hue */ } };
    img.src = src;
    return () => { live = false; };
  }, [src, name]);
  return colour;
}

const initial = (user) => (user?.name || user?.email || '?')[0].toUpperCase();
export const PictureTile = ({ user, className = 'w-9 h-9 rounded-md' }) => user?.photo
  ? <img src={user.photo} alt="" referrerPolicy="no-referrer" className={`${className} object-cover`} />
  : <span className={`${className} grid place-items-center font-semibold text-[15px] pill-ink-bg`}>{user ? initial(user) : <UserRound className="w-[55%] h-[55%]" aria-hidden="true" />}</span>;

// ---- The profile pill at the foot of the rail, the same size as the tabs above it: the picture inside its left end,
// on frosted glass tinted with the picture's colour. Opens the Profile page.
// size: 'wide' (the xl rail: picture and name), 'rail' (the icon rail: picture over "Profile"), 'bar' (the phone bar). ----
const ProfilePill = ({ user, active, onOpen, size = 'wide' }) => {
  const { h, s } = usePictureColour(user?.photo, user?.name || user?.email);
  const name = user ? (user.name || user.email.split('@')[0]) : 'Guest';
  return (
    <button type="button" onClick={onOpen} aria-label={`Profile: ${name}`} aria-current={active ? 'page' : undefined} title="Your profile"
            className={`profile-pill is-${size} ${active ? 'is-active' : ''}`} style={{ '--pill-h': h, '--pill-s': `${s}%` }}>
      <PictureTile user={user} className={size === 'wide' ? 'w-8 h-8 rounded-md' : 'w-7 h-7 rounded-md'} />
      {size === 'wide' && <span className="min-w-0 truncate pill-name">{name}</span>}
      {size === 'rail' && <span className="pill-name">Profile</span>}
    </button>
  );
};

export default ProfilePill;
