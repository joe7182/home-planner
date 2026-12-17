// The wall unit the quantities actually count, named from the chosen masonry system (Phase 6b): «طابوق 24×11.5×7.5 سم»
// rather than "bricks / blocks". Sizes come from src/core/data/masonry.js (length × width × height, cm).
import { MASONRY } from '../../core/data/masonry.js';

const cm = (m) => String(Math.round(m * 1000) / 10);
/** @returns e.g. «طابوق 24×11.5×7.5 سم» / "brick 24×11.5×7.5 cm", or the generic word for an unknown system */
export function masonryUnitName(id, t) {
  const m = MASONRY[id]; if (!m) return t('qtb.unitGeneric');
  const { uL, uW, uH } = m.q;
  return t('qtb.unitName', { kind: t('qtb.unitKind.' + id), size: `${cm(uL)}×${cm(uW)}×${cm(uH)}` });
}
