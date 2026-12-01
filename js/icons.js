// Икони вместо емоджита, за да изглеждат еднакво на всеки телефон.
const img = (name, alt) => `<img class="ico" src="icons/${name}.svg" alt="${alt}">`;
export const OK = img('ok', 'успех');
export const FAIL = img('fail', 'провал');
export const UP = img('up', 'за');
export const DOWN = img('down', 'против');
