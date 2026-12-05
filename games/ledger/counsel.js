// Ivo watches the book. He names a heat or a staffing problem.
// He never staffs a leg and he never lays the routes low.

export function counselLine(state, tier) {
  if (!state || state.paused || (state.lay || 0) > 0) return '';
  const heat = Math.max(0, Math.floor(Number(state.heat) || 0));
  const yard = state.stock ? Math.max(0, Math.floor(Number(state.stock.yard) || 0)) : 0;
  const dock = state.stock ? Math.max(0, Math.floor(Number(state.stock.dock) || 0)) : 0;
  const haul = !!(state.legs && state.legs.haul);
  const drop = !!(state.legs && state.legs.drop);
  if (heat >= 85) return 'Ivo: lay low. The street is too hot.';
  if (tier === 'quiet') return '';
  if (heat >= 70) return 'Ivo: heat is climbing. A lay-low would cool it.';
  if (!haul && yard > 0) return 'Ivo: the yard is waiting. Staff the haul.';
  if (tier === 'sharp' && !drop && dock > 0) return 'Ivo: the dock is holding crates. Staff the drop.';
  if ((!haul || !drop) && yard > 0) return 'Ivo: staff both legs. The yard is waiting.';
  if (tier === 'sharp' && heat >= 48) return 'Ivo: heat is ' + heat + '. There is still room before a lay-low.';
  return '';
}
