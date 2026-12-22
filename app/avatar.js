// One number is the whole avatar: person + 6 × outfit + 36 × dance.
// 0–5 is a person as designed, so choices saved before outfits still work.
export const names=['Kai','Noa','Zane','Mia','Ash','Rae']
export const outfits=[['Original'],['Red',[208,58,62]],['Gold',[226,164,48]],['Green',[38,150,104]],['Blue',[52,104,206]],['Violet',[132,78,200]]]
// The top each person was designed in, for the Original swatch.
export const originals=[[35,35,44],[214,49,112],[201,208,221],[22,138,178],[86,74,111],[245,163,59]]
export const dances=['Groove','Shuffle','Fist pump','Robot']
export const pack=(who,outfit,dance)=>who+6*outfit+36*dance
export const avatar=n=>Number.isInteger(n)&&n>=0&&n<144?{who:n%6,outfit:Math.floor(n/6)%6,dance:Math.floor(n/36)}:null
