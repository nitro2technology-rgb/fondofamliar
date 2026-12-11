// El álbum de cada reunión se habilita una hora antes de que empiece (hora de Colombia, UTC-5).
const apertura = (fecha: string, hora: string) => Date.parse(`${fecha}T${hora.slice(0, 5)}:00-05:00`) - 3_600_000;

export const albumAbierto = (fecha: string, hora: string) => Date.now() >= apertura(fecha, hora);

export const horaApertura = (fecha: string, hora: string) =>
  new Date(apertura(fecha, hora)).toLocaleTimeString("es-CO", { hour: "numeric", minute: "2-digit", timeZone: "America/Bogota" });
