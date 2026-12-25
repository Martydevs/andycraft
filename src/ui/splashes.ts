/** Her birthday as month and day (1-based month): 28 September. */
export const BIRTHDAY = { month: 9, day: 28 };

/** Whether `now` falls on her birthday (local time). */
export const isBirthday = (now = new Date()) => now.getMonth() + 1 === BIRTHDAY.month && now.getDate() === BIRTHDAY.day;

/** The yellow lines that pulse next to the title; one is picked each time the menu appears. */
export const SPLASHES = [
    '¡Feliz cumpleaños!',
    '¡Hecho con amor!',
    '¡Te amo!',
    '¡Edición única en el mundo!',
    '¡Con luciérnagas!',
    '¡Atardecer infinito!',
    '¡Sigue el camino de piedra!',
    '¡Ahora con más abrazos!',
    '¡Sin monstruos, solo amor!',
    '¡Construido bloque por bloque!',
    '¡Mira la pared de fotos!',
    '¡Nivel de amor: máximo!',
    '¡Garantía de por vida!',
    '¡Pétalos incluidos!',
    '¡Mejor contigo!',
    '¡Tú + yo = ❤!',
    '¡Pixel por pixel, te quiero!',
    '¡Cursi y orgulloso!',
    '¡No apto para corazones fríos!',
    '¡Una casita para los dos!',
    '¡Sube el volumen!',
    '¡Sin anuncios, solo cariño!',
    '¡Recuerdos en alta definición!',
    '¡Andrea, la mejor jugadora!'
];

/** Christmas-themed splash lines shown on the home menu while holiday mode is enabled. */
export const HOLIDAY_SPLASHES = [
    '¡Feliz Navidad, Andrea!',
    '¡De André, para Andrea!',
    '¡Mi mejor regalo eres tú!',
    '¡Navidad bloque por bloque!',
    '¡Bajo el muérdago!',
    '¡Nieve, luces y amor!',
    '¡Envuelto con mucho cariño!',
    '¡Magia navideña en cada bloque!',
    '¡Un regalo hecho con amor!',
    '¡Tu casita navideña!',
    '¡Brilla más que las luces!',
    '¡Contigo siempre es Navidad!'
];

/**
 * Picks a splash, preferring the date-specific ones on their day and holiday lines when
 * Christmas mode is active.
 *
 * @param now - The current date.
 * @param previous - The splash shown last time, avoided when possible.
 * @param holiday - Whether Christmas holiday mode is enabled on the home menu.
 * @returns The splash text.
 */
export const pickSplash = (now = new Date(), previous = '', holiday = false) => {
    const month = now.getMonth() + 1;
    const day = now.getDate();
    if (isBirthday(now)) {
        return '¡Feliz cumpleaños, Andrea!';
    }
    if (holiday) {
        if (month === 12 && (day === 24 || day === 25) && previous !== '¡Feliz Navidad, Andrea!') {
            return '¡Feliz Navidad, Andrea!';
        }
        const pool = HOLIDAY_SPLASHES.filter((s) => s !== previous);
        return pool[Math.floor(Math.random() * pool.length)];
    }
    if (month === 2 && day === 14) {
        return '¡Feliz San Valentín!';
    }
    const pool = SPLASHES.filter((s) => s !== previous);
    return pool[Math.floor(Math.random() * pool.length)];
};
