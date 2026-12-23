// Plantillas para mandar un mensaje a una o varias clientas por WhatsApp.
// Variables: {nombre} (primer nombre) y {servicio} (su último servicio).
// Para cambiar o sumar plantillas fijas, editá esta lista; las que crea
// Delfina desde la app se guardan en el navegador del dispositivo.

import { firstName } from './format';

export interface Template {
  id: string;
  title: string;
  occasion: string;
  text: string;
  custom?: boolean;
}

export const TEMPLATES: Template[] = [
  {
    id: 'fiestas-look',
    title: 'Tu look para las fiestas',
    occasion: 'Navidad y Año Nuevo',
    text:
      '¡Hola {nombre}! ✨ Se vienen las fiestas y ya estoy armando la agenda para el 24 y el 31. ¿Querés que te reserve un lugar para tu maquillaje? Voy a domicilio, así te preparás tranqui en tu casa 💕',
  },
  {
    id: 'fiestas-saludo',
    title: 'Saludo de fiestas',
    occasion: 'Fin de año',
    text:
      '¡Hola {nombre}! 🎄 Quería agradecerte por elegirme este año, fue un placer ser parte de tu {servicio}. Te deseo unas fiestas hermosas y un año nuevo lleno de lindos momentos. ¡Un abrazo enorme! Delfi 💕',
  },
  {
    id: 'anio-nuevo',
    title: 'Arrancá el año con todo',
    occasion: 'Enero',
    text:
      '¡Hola {nombre}! ✨ Arrancó el año y ya estoy tomando fechas para los eventos de verano: casamientos, cumples, egresos. Si tenés algo en vista, escribime y lo dejamos agendado 💕',
  },
  {
    id: 'volver',
    title: 'Hace rato que no nos vemos',
    occasion: 'Clientas que no vienen hace tiempo',
    text:
      '¡Hola {nombre}! ¿Cómo estás? Me acordé de tu {servicio} y quería saludarte 💕 Si tenés algún evento en puerta, me encantaría volver a maquillarte. ¡Avisame y vemos fecha!',
  },
  {
    id: 'recomendar',
    title: 'Invitar a recomendar',
    occasion: 'Clientas contentas',
    text:
      '¡Hola {nombre}! Gracias otra vez por confiar en mí 💕 Si tenés una amiga con un evento cerca y me recomendás, te regalo un 10% en tu próximo servicio. ¡Gracias por ser parte!',
  },
  {
    id: 'libre',
    title: 'Mensaje en blanco',
    occasion: 'Escribilo vos',
    text: '¡Hola {nombre}! ',
  },
];

const STORE = 'delfi.plantillas.v1';
const SENT = 'delfi.enviados.v1';

export function loadCustom(): Template[] {
  try {
    const raw = localStorage.getItem(STORE);
    const list = raw ? (JSON.parse(raw) as Template[]) : [];
    return Array.isArray(list) ? list.filter((t) => t && t.id && typeof t.text === 'string') : [];
  } catch {
    return [];
  }
}

export function saveCustom(list: Template[]) {
  try {
    localStorage.setItem(STORE, JSON.stringify(list));
  } catch {
    // Sin almacenamiento disponible: la plantilla dura hasta cerrar la página.
  }
}

/** Arma el texto para una clienta. */
export function fillTemplate(text: string, c: { name: string; lastService?: string | null }): string {
  const servicio = (c.lastService || 'maquillaje').toLowerCase();
  return text.replace(/\{nombre\}/g, firstName(c.name) || c.name).replace(/\{servicio\}/g, servicio);
}

/** Clave corta de un texto, para recordar a quién ya se le mandó ese mensaje. */
export function textKey(text: string): string {
  let h = 0;
  for (let i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) | 0;
  return String(h >>> 0);
}

type SentMap = Record<string, { at: string; ids: string[] }>;

function readSent(): SentMap {
  try {
    return JSON.parse(localStorage.getItem(SENT) || '{}') as SentMap;
  } catch {
    return {};
  }
}

export function sentIds(key: string): string[] {
  return readSent()[key]?.ids ?? [];
}

export function markSent(key: string, clientId: string) {
  try {
    const all = readSent();
    const entry = all[key] ?? { at: new Date().toISOString(), ids: [] };
    if (!entry.ids.includes(clientId)) entry.ids.push(clientId);
    entry.at = new Date().toISOString();
    all[key] = entry;
    // Guardamos solo los últimos 30 mensajes.
    const keys = Object.keys(all).sort((a, b) => all[b].at.localeCompare(all[a].at)).slice(0, 30);
    localStorage.setItem(SENT, JSON.stringify(Object.fromEntries(keys.map((k) => [k, all[k]]))));
  } catch {
    // Ignorado: solo sirve para marcar en pantalla.
  }
}
