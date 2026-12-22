// One meaning per show button. Each renderer draws in its own style, but takes its strengths from here.
const clamp=n=>Math.min(1,Math.max(0,n))
// The second light colour that goes with each swatch in the show controls.
export const PARTNER={'#9862ff':'#ff5a2a','#ec429b':'#1fb6ff','#1beccc':'#c02bff','#438cff':'#ff2f9a','#ff903e':'#6a4bff'}
export function showLevels(state,beat,reduced){
 const show=state.show||{},gain=clamp(state.intensity??.85)*(reduced?.65:1),level=+state.level||0
 // Songs above 150 BPM pulse on every second beat, so the light never flashes more than 2.5 times a second.
 const at=beat*((state.bpm||124)>150?.5:1)
 const pulse=show.reactive!==false&&!reduced&&level>.002?Math.exp(-5*(at-Math.floor(at)))*clamp(level*5):0
 const lift=gain*(.75+.25*pulse)
 return {pulse,
  lights:show.lights!==false?lift:0,
  lasers:show.lasers!==false&&!reduced?lift:0,
  smoke:show.smoke&&!reduced?gain:0,
  led:show.led!==false?lift:0}
}
