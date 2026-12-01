// Runtime flags shared by UI modules.  AEML, NTUST
let isTampered = false;
export const tampered = () => isTampered;
export const setTampered = (v: boolean) => { isTampered = v; };
